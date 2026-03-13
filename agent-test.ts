// agent-test.ts
// Run this from any machine to hire your Pi servo robot via x402
// Usage: npx ts-node agent-test.ts

import axios from 'axios'
import * as readline from 'readline'

// ─── Config ──────────────────────────────────────────────────────
const GATEWAY = 'https://gateway.spraay.app'
const ROBOT_ID = process.env.ROBOT_ID || ''   // set after registration
const WALLET   = process.env.WALLET_ADDRESS || ''
const API_KEY  = process.env.SPRAAY_API_KEY || ''

const POLL_INTERVAL = 2000   // ms between status checks
const POLL_TIMEOUT  = 60000  // max wait time

// ─── Helpers ─────────────────────────────────────────────────────
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function log(emoji: string, msg: string) {
  console.log(`${emoji}  ${msg}`)
}

function printDivider() {
  console.log('─'.repeat(55))
}

// ─── x402 Payment Handler ─────────────────────────────────────────
// This is a simplified x402 flow for demo purposes.
// In production use the official x402 client from Coinbase.
async function handleX402Payment(paymentDetails: any): Promise<string> {
  log('💳', `Payment required: ${paymentDetails.accepts?.[0]?.maxAmountRequired} USDC`)
  log('🔗', `Chain: ${paymentDetails.accepts?.[0]?.network}`)

  // In a real agent this would be signed by the wallet
  // For the demo we return a mock token — replace with real x402 signing
  // e.g. import { createPayment } from '@coinbase/x402'
  const mockPaymentToken = Buffer.from(JSON.stringify({
    wallet: WALLET,
    amount: paymentDetails.accepts?.[0]?.maxAmountRequired,
    asset: paymentDetails.accepts?.[0]?.asset,
    payTo: paymentDetails.accepts?.[0]?.payTo,
    timestamp: Date.now()
  })).toString('base64')

  return mockPaymentToken
}

// ─── Core Functions ──────────────────────────────────────────────

async function discoverRobots(capability?: string) {
  const params: any = {}
  if (capability) params.capability = capability

  const { data } = await axios.get(`${GATEWAY}/robots`, { params })
  return data.robots || []
}

async function hireRobot(
  robotId: string,
  task: string,
  parameters: Record<string, any> = {},
  timeoutSeconds: number = 30
): Promise<any> {

  const endpoint = `${GATEWAY}/robots/${robotId}/task`

  // Step 1 — attempt without payment (expect 402)
  let taskId: string
  try {
    const { data } = await axios.post(endpoint, {
      task,
      parameters,
      timeout_seconds: timeoutSeconds
    })
    taskId = data.task_id

  } catch (err: any) {
    if (err.response?.status !== 402) {
      throw new Error(`Unexpected error: ${err.message}`)
    }

    // Step 2 — handle x402 payment
    log('🔐', 'Received 402 — processing payment...')
    const paymentToken = await handleX402Payment(err.response.data)

    // Step 3 — retry with payment header
    const { data } = await axios.post(
      endpoint,
      { task, parameters, timeout_seconds: timeoutSeconds },
      { headers: { 'X-PAYMENT': paymentToken } }
    )
    taskId = data.task_id
    log('✅', `Payment accepted — task dispatched`)
    log('🆔', `Task ID: ${taskId}`)
  }

  // Step 4 — poll for completion
  return await pollTask(robotId, taskId, timeoutSeconds)
}

async function pollTask(
  robotId: string,
  taskId: string,
  timeoutSeconds: number
): Promise<any> {

  const deadline = Date.now() + (timeoutSeconds * 1000)
  let lastStatus = ''

  log('⏳', 'Waiting for robot to complete task...\n')

  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL)

    const { data } = await axios.get(
      `${GATEWAY}/robots/${robotId}/tasks/${taskId}`
    )

    if (data.status !== lastStatus) {
      log('📊', `Status: ${data.status}`)
      lastStatus = data.status
    }

    if (['COMPLETED', 'FAILED', 'TIMEOUT'].includes(data.status)) {
      return data
    }
  }

  throw new Error(`Polling timed out after ${timeoutSeconds}s`)
}

// ─── Interactive Demo Menu ────────────────────────────────────────

async function interactiveMenu(robotId: string) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  })

  const question = (q: string): Promise<string> =>
    new Promise(resolve => rl.question(q, resolve))

  console.log('\n🤖 RTP Agent Test Client')
  console.log(`   Connected to robot: ${robotId}`)
  printDivider()

  while (true) {
    console.log('\nAvailable tasks:')
    console.log('  1. pick   — servo moves to grab position')
    console.log('  2. place  — servo moves to drop position')
    console.log('  3. scan   — servo angles for scanning')
    console.log('  4. move   — servo moves to custom angle')
    console.log('  5. Discover all robots')
    console.log('  6. Exit')
    printDivider()

    const choice = await question('Select task (1-6): ')

    try {
      switch (choice.trim()) {

        case '1': {
          const item = await question('Item name (or press enter for default): ')
          printDivider()
          log('🦾', `Hiring robot for PICK task...`)
          const result = await hireRobot(robotId, 'pick', {
            item: item || 'test-object',
            from_location: 'bin_A1'
          })
          printResult(result)
          break
        }

        case '2': {
          const dest = await question('Destination (or press enter for default): ')
          printDivider()
          log('🦾', `Hiring robot for PLACE task...`)
          const result = await hireRobot(robotId, 'place', {
            to_location: dest || 'conveyor_1'
          })
          printResult(result)
          break
        }

        case '3': {
          const target = await question('Scan target (or press enter for default): ')
          printDivider()
          log('📷', `Hiring robot for SCAN task...`)
          const result = await hireRobot(robotId, 'scan', {
            target: target || 'barcode',
            sensor_type: 'vision'
          }, 10)
          printResult(result)
          break
        }

        case '4': {
          const angleStr = await question('Angle in degrees (0-180): ')
          const angle = parseInt(angleStr) || 90
          printDivider()
          log('🔄', `Hiring robot for MOVE task — angle: ${angle}°`)
          const result = await hireRobot(robotId, 'move', { angle })
          printResult(result)
          break
        }

        case '5': {
          printDivider()
          log('🔍', 'Discovering all RTP robots...\n')
          const robots = await discoverRobots()
          if (robots.length === 0) {
            log('⚠️', 'No robots found')
          } else {
            robots.forEach((r: any, i: number) => {
              console.log(`  ${i + 1}. ${r.name} (${r.robot_id})`)
              console.log(`     Capabilities: ${r.capabilities.join(', ')}`)
              console.log(`     Price: ${r.price_per_task} ${r.currency}`)
              console.log(`     Chain: ${r.chain}\n`)
            })
          }
          break
        }

        case '6': {
          log('👋', 'Goodbye!')
          rl.close()
          process.exit(0)
        }

        default:
          log('⚠️', 'Invalid choice — enter 1-6')
      }

    } catch (err: any) {
      log('❌', `Error: ${err.message}`)
    }
  }
}

function printResult(result: any) {
  printDivider()
  if (result.status === 'COMPLETED') {
    log('🎉', `Task COMPLETED successfully!`)
    log('📝', `Output: ${result.result?.output}`)
    if (result.result?.data) {
      log('📦', `Data: ${JSON.stringify(result.result.data, null, 2)}`)
    }
    log('💰', `Payment released to operator`)
    if (result.payment?.tx_hash) {
      log('🔗', `Tx: https://basescan.org/tx/${result.payment.tx_hash}`)
    }
  } else {
    log('❌', `Task ${result.status}`)
    log('📝', `Error: ${result.result?.error || 'Unknown error'}`)
  }
  printDivider()
}

// ─── Run Modes ───────────────────────────────────────────────────

async function runQuickTest(robotId: string) {
  log('🚀', 'Running quick test sequence...\n')
  printDivider()

  const tasks = [
    { task: 'pick',  params: { item: 'SKU-001', from_location: 'bin_A1' } },
    { task: 'scan',  params: { target: 'barcode', sensor_type: 'vision' } },
    { task: 'place', params: { to_location: 'conveyor_1' } },
    { task: 'move',  params: { angle: 45 } },
    { task: 'move',  params: { angle: 90 } },
  ]

  let passed = 0
  let failed = 0

  for (const { task, params } of tasks) {
    try {
      log('▶️', `Testing: ${task}`)
      const result = await hireRobot(robotId, task, params, 15)
      if (result.status === 'COMPLETED') {
        log('✅', `${task} — PASSED`)
        passed++
      } else {
        log('❌', `${task} — FAILED (${result.status})`)
        failed++
      }
    } catch (err: any) {
      log('❌', `${task} — ERROR: ${err.message}`)
      failed++
    }
    await sleep(1000)
  }

  printDivider()
  console.log(`\n📊 Test Results: ${passed} passed, ${failed} failed`)
  if (failed === 0) {
    console.log('🎉 All tasks completed — your robot is RTP ready!\n')
  }
}

// ─── Entry Point ─────────────────────────────────────────────────

async function main() {
  console.log('\n💧 RTP Agent Test Client v1.0')
  console.log('   Spraay Gateway:', GATEWAY)
  printDivider()

  // Get robot ID — from env, arg, or discover
  let robotId = ROBOT_ID || process.argv[2]

  if (!robotId) {
    log('🔍', 'No ROBOT_ID set — discovering robots...')
    const robots = await discoverRobots('pick')
    if (robots.length === 0) {
      log('❌', 'No robots found. Is your Pi robot running?')
      process.exit(1)
    }
    robotId = robots[0].robot_id
    log('✅', `Found robot: ${robots[0].name} (${robotId})`)
  }

  // Run mode — quick test or interactive
  const mode = process.argv[3] || 'interactive'

  if (mode === 'test') {
    await runQuickTest(robotId)
  } else {
    await interactiveMenu(robotId)
  }
}

main().catch(err => {
  log('❌', `Fatal error: ${err.message}`)
  process.exit(1)
})

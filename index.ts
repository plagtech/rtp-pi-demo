import { RTPDevice } from '@spraay/rtp-sdk'
import { Gpio } from 'pigpio'

// ─── Servo Control ───────────────────────────────────────────────
// SG90 servo: 500μs = 0°, 1500μs = 90°, 2500μs = 180°
const SERVO_PIN = 17
const servo = new Gpio(SERVO_PIN, { mode: Gpio.OUTPUT })

const POSITIONS = {
  home:  1500,   // 90° — neutral/resting position
  pick:  500,    // 0°  — reach down to grab
  place: 2500,   // 180° — reach across to drop
  scan:  1000,   // 45° — angled for scanning
}

function moveServo(pulseWidth: number): Promise<void> {
  return new Promise((resolve) => {
    servo.servoWrite(pulseWidth)
    setTimeout(resolve, 1000) // wait 1s for servo to reach position
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// ─── RTP Device Setup ─────────────────────────────────────────────
const robot = new RTPDevice({
  name: 'ServoBot-Pi-01',
  description: 'Raspberry Pi servo arm — pick, place, scan demo',
  capabilities: ['pick', 'place', 'scan', 'move'],
  pricePerTask: '0.01',
  currency: 'USDC',
  chain: 'base',
  paymentAddress: process.env.WALLET_ADDRESS!,
  apiKey: process.env.SPRAAY_API_KEY!,
  connection: {
    type: 'webhook',
    webhookUrl: `http://${process.env.PUBLIC_IP}:3100/rtp/task`,
    secret: process.env.WEBHOOK_SECRET
  },
  tags: ['raspberry-pi', 'servo', 'demo', 'arm']
})

// ─── Task Handlers ────────────────────────────────────────────────

robot.onTask('pick', async (params, task) => {
  console.log(`🦾 PICK task received — item: ${params.item}`)
  
  await task.progress()                    // signal IN_PROGRESS
  await moveServo(POSITIONS.pick)          // move to grab position
  await sleep(500)                         // hold
  await moveServo(POSITIONS.home)          // return home
  
  await task.complete({
    output: `Picked ${params.item || 'item'} successfully`,
    data: { final_position: 'home', pulse_width: POSITIONS.pick }
  })
  console.log(`✅ PICK complete`)
})

robot.onTask('place', async (params, task) => {
  console.log(`🦾 PLACE task received — destination: ${params.to_location}`)
  
  await task.progress()
  await moveServo(POSITIONS.place)         // move to drop position
  await sleep(500)
  await moveServo(POSITIONS.home)          // return home
  
  await task.complete({
    output: `Placed item at ${params.to_location || 'destination'}`,
    data: { final_position: 'home', pulse_width: POSITIONS.place }
  })
  console.log(`✅ PLACE complete`)
})

robot.onTask('scan', async (params, task) => {
  console.log(`📷 SCAN task received — target: ${params.target}`)
  
  await task.progress()
  await moveServo(POSITIONS.scan)          // angle for scanning
  await sleep(2000)                        // hold for 2s (simulating scan)
  await moveServo(POSITIONS.home)
  
  // Simulate scan result
  const scanResult = {
    target: params.target || 'unknown',
    detected: true,
    value: `ITEM-${Math.floor(Math.random() * 9000) + 1000}`,
    confidence: 0.97
  }
  
  await task.complete({
    output: `Scanned: ${scanResult.value}`,
    data: scanResult
  })
  console.log(`✅ SCAN complete — detected: ${scanResult.value}`)
})

robot.onTask('move', async (params, task) => {
  console.log(`🔄 MOVE task received — angle: ${params.angle}°`)
  
  await task.progress()
  
  // Convert angle (0-180) to pulse width (500-2500)
  const angle = Math.min(180, Math.max(0, params.angle || 90))
  const pulseWidth = Math.round(500 + (angle / 180) * 2000)
  
  await moveServo(pulseWidth)
  
  await task.complete({
    output: `Moved to ${angle}°`,
    data: { angle, pulse_width: pulseWidth }
  })
  console.log(`✅ MOVE complete — angle: ${angle}°`)
})

// ─── Startup ──────────────────────────────────────────────────────

async function main() {
  console.log('🤖 ServoBot-Pi-01 starting up...')
  
  // Home the servo on startup
  await moveServo(POSITIONS.home)
  console.log('✅ Servo homed')
  
  // Register with Spraay gateway
  const { robotId, endpoint } = await robot.register()
  console.log(`📡 Registered as: ${robotId}`)
  console.log(`💧 x402 endpoint: ${endpoint}`)
  
  // Start listening for tasks
  robot.listen(3100)
  console.log('👂 Listening for tasks on port 3100...')
  console.log('\nReady to accept x402 payments 🚀\n')
}

main().catch(console.error)

// Cleanup on exit
process.on('SIGINT', () => {
  servo.servoWrite(0)  // stop servo signal
  process.exit(0)
})

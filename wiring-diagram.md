# Wiring Diagram — SG90 Servo to Raspberry Pi

---

## GPIO Pin Reference
```
Raspberry Pi 4 — Top View (GPIO header)
Left column = odd pins, Right column = even pins

 3.3V  [ 1] [ 2] 5V        ← connect servo RED wire to Pin 2
 GPIO2 [ 3] [ 4] 5V
 GPIO3 [ 5] [ 6] GND       ← connect servo BROWN wire to Pin 6
 GPIO4 [ 7] [ 8] GPIO14
   GND [ 9] [10] GPIO15
GPIO17 [11] [12] GPIO18     ← connect servo ORANGE wire to Pin 11
GPIO27 [13] [14] GND
GPIO22 [15] [16] GPIO23
  3.3V [17] [18] GPIO24
GPIO10 [19] [20] GND
 GPIO9 [21] [22] GPIO25
GPIO11 [23] [24] GPIO8
   GND [25] [26] GPIO7
 GPIO0 [27] [28] GPIO1
 GPIO5 [29] [30] GND
 GPIO6 [31] [32] GPIO12
GPIO13 [33] [34] GND
GPIO19 [35] [36] GPIO16
GPIO26 [37] [38] GPIO20
   GND [39] [40] GPIO21
```

---

## Connection Table

| Pi Pin | Pi Label | Servo Wire | Servo Function |
|--------|----------|------------|----------------|
| Pin 2  | 5V       | Red        | Power          |
| Pin 6  | GND      | Brown      | Ground         |
| Pin 11 | GPIO 17  | Orange     | Signal         |

---

## Step by Step

**1. Power off your Pi before wiring.**

**2. Identify the servo wires:**
- Red → power (5V)
- Brown or Black → ground (GND)
- Orange or Yellow → signal (GPIO)

Some SG90 servos use slightly different colors — always verify with
your specific servo's datasheet. When in doubt:
- Middle wire = power (Red)
- Darkest wire = ground (Brown/Black)
- Remaining wire = signal (Orange/Yellow/White)

**3. Using the breadboard:**

Place the servo's connector on the breadboard. Use jumper wires to
connect from the breadboard to the Pi's GPIO header:
```
Servo connector on breadboard
┌─────────────────────────┐
│  [Brown] [Red] [Orange] │
└────┬───────┬──────┬─────┘
     │       │      │
     │       │      └──── Jumper → Pi Pin 11 (GPIO 17)
     │       └─────────── Jumper → Pi Pin 2  (5V)
     └─────────────────── Jumper → Pi Pin 6  (GND)
```

**4. Double-check connections before powering on:**
- Brown/Black → GND only (never to 5V — will damage Pi)
- Red → 5V only (never to GPIO — will damage Pi)
- Orange/Yellow/White → GPIO 17 only

**5. Power on the Pi.**

When the RTP robot code starts, the servo will move to the home
position (90°) as a startup confirmation.

---

## Servo Position Reference

| Position | Pulse Width | Angle | Used For |
|----------|-------------|-------|----------|
| Home     | 1500 μs     | 90°   | Resting / neutral |
| Pick     | 500 μs      | 0°    | Reach down to grab |
| Place    | 2500 μs     | 180°  | Reach across to drop |
| Scan     | 1000 μs     | 45°   | Angled for scanning |
| Custom   | 500–2500 μs | 0–180°| `move` task with angle param |

---

## Multiple Servos

To add more servos for additional capabilities, wire them to
different GPIO pins and update `index.ts`:
```typescript
// index.ts — multiple servo setup
const SERVOS = {
  arm:    new Gpio(17, { mode: Gpio.OUTPUT }),  // GPIO 17 — Pin 11
  wrist:  new Gpio(27, { mode: Gpio.OUTPUT }),  // GPIO 27 — Pin 13
  gripper: new Gpio(22, { mode: Gpio.OUTPUT }), // GPIO 22 — Pin 15
}
```

Each servo needs its own power (5V), ground (GND), and signal (GPIO)
connection. The Pi has multiple 5V and GND pins — check the GPIO
reference above.

For more than 2-3 servos, use a dedicated servo driver board
(PCA9685) to avoid drawing too much current from the Pi's GPIO pins.

---

## Troubleshooting

**Servo not moving:**
- Check all three wire connections
- Verify Pi is providing 5V on Pin 2 (measure with multimeter)
- Confirm GPIO 17 is set as output in code
- Try a different GPIO pin and update code accordingly

**Servo jittering:**
- Power supply may be underpowered — use a 5V 3A supply minimum
- Add a 100μF capacitor between 5V and GND on the breadboard
- Shorten jumper wires if possible

**Pi not booting:**
- Check for short circuits — brown/black wire must never touch 5V
- Remove servo wiring and test Pi alone first

**Permission error on GPIO:**
```bash
sudo usermod -a -G gpio pi
# Then logout and back in
```

---

## Safe Voltage Ranges

| Pi Pin | Voltage | Max Current |
|--------|---------|-------------|
| 5V (Pin 2/4) | 5V | 300mA total from GPIO header |
| 3.3V (Pin 1/17) | 3.3V | 50mA total |
| GPIO pins | 3.3V logic | 16mA per pin |

The SG90 servo draws ~100-250mA under load. For multiple servos or
heavier actuators, power them from an external 5V supply sharing
ground with the Pi — do not draw from the Pi's 5V pins.

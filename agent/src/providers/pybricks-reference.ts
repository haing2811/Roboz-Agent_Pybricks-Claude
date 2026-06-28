/**
 * Pybricks framework reference data
 * Embedded into the AI's system prompt so it understands Pybricks APIs and patterns.
 * Based on docs.pybricks.com (v4.1 stable).
 */

export const PYBRICKS_REFERENCE = `\
## Pybricks Framework Reference (v4.1)

Pybricks is a MicroPython framework for LEGO smart hubs (BOOST, City, Technic, SPIKE, MINDSTORMS).
Scripts run directly on the hub. Code from Windows/Mac/Linux/Chromebook/Android.

---

## Supported Hubs (pybricks.hubs)

| Hub | Class | Notes |
|---|---|---|
| MoveHub | MoveHub | No floats |
| City Hub | CityHub | |
| Technic Hub | TechnicHub | Has IMU |
| SPIKE Prime | PrimeHub | Has IMU, display, speaker |
| MINDSTORMS Inventor | InventorHub | Same firmware as PrimeHub |
| SPIKE Essential | EssentialHub | |

### PrimeHub / InventorHub (most features)
\`\`\`python
from pybricks.hubs import PrimeHub
hub = PrimeHub(top_side=Axis.Z, front_side=Axis.X)
\`\`\`
\`top_side\`/\`front_side\` configure how the hub is mounted so IMU readings match robot reference frame.

### Status Light (all hubs: hub.light)
\`\`\`python
hub.light.on(Color.RED)
hub.light.off()
hub.light.blink(Color.RED, [500, 500])        # [on_ms, off_ms, ...], repeats
hub.light.animate([Color.RED, Color.GREEN], interval=500)
\`\`\`

### Matrix Display (PrimeHub/InventorHub only: hub.display)
\`\`\`python
hub.display.off()
hub.display.pixel(row, col, brightness=100)    # row=0 top, col=0 left
hub.display.icon(Icon.HEART)                  # also 2D list of brightness %
hub.display.icon(Icon.HEART / 2)              # dim, arithmetic supported
hub.display.icon(Icon.EYE_LEFT + Icon.EYE_RIGHT)
hub.display.number(42)                         # -99 to 99; >99 shows '>'
hub.display.char("A")                          # a-z, A-Z, punctuation
hub.display.text("Hello", on=500, off=50)      # scrolls char by char, then off
\`\`\`

### Buttons (all hubs: hub.buttons)
\`\`\`python
pressed = hub.buttons.pressed()     # Returns set: Button.LEFT, RIGHT, CENTER, BLUETOOTH
\`\`\`

### IMU (TechnicHub, PrimeHub/InventorHub, EssentialHub: hub.imu)
\`\`\`python
hub.imu.ready()              # True once stationary long enough to calibrate
hub.imu.stationary()         # True if not moving for 1+ second
hub.imu.up(calibrated=True)             # Side facing up (TOP/BOTTOM/LEFT/RIGHT/FRONT/BACK)
hub.imu.tilt(calibrated=True)           # (pitch, roll) deg
hub.imu.heading()            # accumulated heading deg, clockwise positive, no wrap at ±180
hub.imu.reset_heading(angle)            # raises OSError if DriveBase uses gyro — use drive.reset() instead
hub.imu.acceleration(Axis.X, calibrated=True)   # mm/s² along axis, or full vector if axis omitted
hub.imu.angular_velocity(Axis.Z, calibrated=True) # deg/s, or full vector
hub.imu.rotation(Axis.X, calibrated=True)        # accumulated rotation, one axis only
hub.imu.orientation()        # 3x3 rotation Matrix (robot X/Y/Z axes)
hub.imu.settings(
    angular_velocity_threshold=2,       # deg/s
    acceleration_threshold=2500,         # mm/s²
    heading_correction=360,             # deg per actual 360° turn (per-hub variance)
)
\`\`\`
Every IMU reading defaults to \`calibrated=True\` (v3.6+) — raw via \`calibrated=False\`.

### Speaker (PrimeHub/InventorHub only: hub.speaker)
\`\`\`python
hub.speaker.volume(80)            # 0–100%
await hub.speaker.beep(frequency=500, duration=100)  # 64–24000 Hz; duration<0 plays indefinitely
await hub.speaker.play_notes(["C4/4", "G4/4"], tempo=120)
# Note: <note A-G or R(rest)><octave 2-8>/<duration 1,2,4,8,...>[.][_]
# '.' = dotted (1.5x). '_' = tie (no gap). B#/Cb and E#/Fb invalid.
\`\`\`

### Battery (all hubs: hub.battery)
\`\`\`python
hub.battery.voltage()   # mV
hub.battery.current()   # mA
\`\`\`

### System (all hubs: hub.system)
\`\`\`python
hub.system.info()        # dict: name, reset_reason, host_connected_ble/usb, program_start_type, program_id
hub.system.set_stop_button(Button.CENTER)   # kill-switch; None disables (hold CENTER 3s still works)
hub.system.storage(offset, write=b'...')     # persist 512B max; cleared on fw update; NOT saved if battery pulled while running
hub.system.storage(offset, read=N)
hub.system.reset_storage()   # also erases user programs
hub.system.shutdown()
\`\`\`

---

## Motors and Devices (pybricks.pupdevices)

### DCMotor (no rotation sensor)
\`\`\`python
from pybricks.pupdevices import DCMotor
motor = DCMotor(Port.A, positive_direction=Direction.CLOCKWISE)
motor.dc(50)     # -100 to 100% duty cycle
motor.stop()
motor.brake()
motor.settings(max_voltage=9000)   # mV
\`\`\`

### Motor (with rotation sensor)
\`\`\`python
from pybricks.pupdevices import Motor
motor = Motor(Port.A,
    positive_direction=Direction.CLOCKWISE,  # or COUNTERCLOCKWISE
    gears=None,        # e.g. [12, 36] or [[12,36],[20,16,40]] for compound gear trains
    reset_angle=True,  # True resets to absolute marker on init, or pass a number
    profile=None,      # position tolerance in deg (~11° default), used by run_target/track_target
)

# Measuring
motor.angle()           # current angle in deg
motor.reset_angle(0)     # set angle; None resets to absolute marker
motor.speed(window=100)  # deg/s averaged over last N ms
motor.load()             # load torque in mNm
motor.stalled()          # bool
motor.done()             # bool — is current maneuver complete?

# Run commands
motor.run(500)                              # run forever at deg/s
motor.dc(50)                                # duty cycle % (no speed control)
await motor.run_time(500, 2000, then=Stop.HOLD, wait=True)
await motor.run_angle(500, 360, then=Stop.HOLD, wait=True)
await motor.run_target(500, 90, then=Stop.HOLD, wait=True)
await motor.run_until_stalled(200, then=Stop.COAST, duty_limit=50)
motor.track_target(90)                      # fast no-ramp tracking, good for live following

# Stop
motor.stop()    # coast — spin freely
motor.brake()   # passive electrical brake
motor.hold()    # active PID hold at current angle

# Control
motor.control.limits(speed=1000, acceleration=2000, torque=200)
motor.control.pid(kp, ki, kd, integral_deadzone, integral_rate)
motor.control.target_tolerances(speed=50, position=11)
motor.control.stall_tolerances(speed=50, time=250)
motor.settings(max_voltage=9000)
motor.close()   # frees the port for re-initialization

# Motor Model
motor.model.state()       # (angle, speed, current, stalled) — model-estimated
\`\`\`

---

## Sensors

### ColorSensor
\`\`\`python
from pybricks.pupdevices import ColorSensor
sensor = ColorSensor(Port.A)
sensor.color()      # Color constant or None
sensor.hsv()       # (hue, saturation, value)
sensor.ambient()   # ambient light %
sensor.reflection() # reflected light %
sensor.lights.on(Color.RED); sensor.lights.off()
\`\`\`

### UltrasonicSensor
\`\`\`python
sensor = UltrasonicSensor(Port.A)
sensor.distance()   # mm, up to ~2000mm
sensor.presence()   # bool — detects OTHER ultrasonic sensors nearby
sensor.lights.on([100, 0, 100, 0])   # per-LED brightness
\`\`\`

### ForceSensor
\`\`\`python
sensor = ForceSensor(Port.A)
sensor.force()           # Newtons
sensor.distance()        # compression distance in mm
sensor.pressed(force=3) # bool
sensor.touched()         # bool — very light touch, lower threshold
\`\`\`

### ColorDistanceSensor (City/BOOST)
\`\`\`python
sensor = ColorDistanceSensor(Port.A)
sensor.color(); sensor.distance(); sensor.reflection(); sensor.ambient(); sensor.hsv()
sensor.light.on(Color.RED)
\`\`\`

### InfraredSensor
\`\`\`python
sensor = InfraredSensor(Port.A)
sensor.distance()   # % relative distance
sensor.count()      # object count
\`\`\`

### TiltSensor
\`\`\`python
sensor = TiltSensor(Port.A)
sensor.tilt()   # (pitch, roll) deg
sensor.up()     # Side facing up
\`\`\`

### Remote (Powered Up Remote)
\`\`\`python
remote = Remote(address=None, timeout=10000)
remote.buttons.pressed()   # Set[Button] — LEFT_PLUS, LEFT_MINUS, RIGHT_PLUS, RIGHT_MINUS
remote.light.on(Color.RED)
\`\`\`

---

## Robotics (pybricks.robotics)

### DriveBase (two-wheeled differential drive)
\`\`\`python
from pybricks.robotics import DriveBase
drive = DriveBase(left_motor, right_motor, wheel_diameter=56, axle_track=112)
\`\`\`
Positive distance/speed = forward. Positive angle/turn_rate = clockwise (right) viewed from above.

#### Fixed maneuvers
\`\`\`python
await drive.straight(500, then=Stop.HOLD, wait=True)
await drive.turn(90, then=Stop.HOLD, wait=True, absolute=False)  # absolute=True = turn TO heading
await drive.arc(radius=100, angle=90, then=Stop.HOLD, wait=True)  # radius can't be 0
await drive.move_by(dx=200, dy=100, then=Stop.HOLD)  # absolute X/Y on drive area
\`\`\`
Tip: use \`then=Stop.COAST\` on the final maneuver if you don't want wheels fighting to hold position.

#### Continuous drive
\`\`\`python
drive.drive(speed=200, turn_rate=0)   # mm/s + deg/s; runs until stop() or another drive() call
drive.stop()    # coast
drive.brake()   # passive brake
drive.hold()    # active hold
\`\`\`

#### Measuring
\`\`\`python
drive.distance()   # mm since last reset (wheel-estimated; wheels may slip)
drive.angle()      # deg since last reset — uses gyro if use_gyro(True)
drive.state()      # (distance, speed, angle, turn_rate)
drive.done()       # bool
drive.stalled()    # bool
drive.reset(distance=0, angle=0)   # also calls stop(); resets gyro heading if use_gyro(True)
\`\`\`

#### Gyro driving
\`\`\`python
drive.use_gyro(True)   # uses hub IMU for straighter driving + accurate turns; calls stop() on toggle
\`\`\`
Requires correct \`top_side\`/\`front_side\` on hub init. You may need e.g. \`turn(357)\` instead of \`turn(360)\` per-hub.

#### Settings
\`\`\`python
drive.settings(straight_speed=200, straight_acceleration=750,
               turn_rate=150, turn_acceleration=750)
# acceleration can be a single value or (accel, decel) tuple
# These do NOT apply to drive() — that takes speed/turn_rate directly
\`\`\`

#### Calibration tips
1. Drive 1000mm, measure actual → adjust \`wheel_diameter\` (too short = decrease, too far = increase)
2. Turn 360°, check return → adjust \`axle_track\` (too little turn = increase, too much = decrease)
LEGO beam hole spacing = 8mm center-to-center (handy for measuring).

#### Individual motors
After building a DriveBase, you can still use \`left_motor\`/\`right_motor\` directly. Calling a DriveBase method cancels any in-progress individual-motor maneuver and vice versa.

### Car — front-wheel steering (v3.4+)
\`\`\`python
from pybricks.robotics import Car
car = Car(steer_motor, drive_motors, torque_limit=100)
# drive_motors: single Motor or tuple of Motors
car.steer(percentage)     # -100 (full left) to 100 (full right)
car.drive_power(power)   # -100..100% battery voltage, instant (below 10% coasts)
car.drive_speed(speed)   # deg/s with smooth accel/decel + load compensation
\`\`\`

---

## Parameters (pybricks.parameters)

\`\`\`python
# Port
Port.A, Port.B, Port.C, Port.D, Port.E, Port.F

# Direction
Direction.CLOCKWISE, Direction.COUNTERCLOCKWISE

# Stop
Stop.COAST    # spin freely
Stop.BRAKE    # passive brake (resistance)
Stop.HOLD     # active position hold
Stop.NONE     # no stop action (keep going)

# Color
Color.RED, GREEN, BLUE, YELLOW, ORANGE, MAGENTA, VIOLET, WHITE, BLACK, NONE
Color(h=0, s=100, v=100)   # custom HSV: h=0-359, s/v=0-100
Color.RED * 0.5             # dim
Color.RED + Color.BLUE      # combine

# Button
Button.LEFT, RIGHT, CENTER, BLUETOOTH
Button.LEFT_PLUS, LEFT_MINUS, RIGHT_PLUS, RIGHT_MINUS  # Remote only

# Axis (negatable: -Axis.X)
Axis.X, Axis.Y, Axis.Z

# Side
Side.TOP, BOTTOM, LEFT, RIGHT, FRONT, BACK

# Icon
Icon.UP/DOWN/LEFT/RIGHT, HEART, CIRCLE, CROSS, SQUARE, TRIANGLE_*
Icon.ARROW_UP/DOWN/LEFT/RIGHT, EYE_LEFT, EYE_LEFT_BLINK, etc.
Icon.HEART / 2  # dim; Icon.EYE_LEFT + EYE_RIGHT  # overlay
\`\`\`

---

## Tools (pybricks.tools)

### Timing
\`\`\`python
from pybricks.tools import wait, StopWatch
await wait(1000)           # pause ms; await optional without run_task
sw = StopWatch()
sw.time()                  # ms elapsed
sw.pause(); sw.resume()
sw.reset()                 # resets to 0, preserves running/paused state
\`\`\`

### Input
\`\`\`python
from pybricks.tools import read_input_byte
byte = read_input_byte(last=False, chr=False)
# last=True: get most recent, discard rest of buffer; False: FIFO
# chr=True: return 1-char string instead of int; returns None if not printable
\`\`\`

### Menu (PrimeHub/InventorHub only)
\`\`\`python
from pybricks.tools import hub_menu
selected = hub_menu("A", "B", "C")  # shows symbols, waits for button, returns chosen
\`\`\`

### Linear Algebra (moved from pybricks.geometry in v3.3)
\`\`\`python
from pybricks.tools import Matrix, vector, cross
m = Matrix([[1,2],[3,4]])   # immutable
m.T; m.shape                # (rows, cols)
# Supports +, -, * (matrix mult, scalar mult/div)

v = vector(1.0, 2.0)        # 2x1 column Matrix
v = vector(1.0, 2.0, 3.0)  # 3x1 column Matrix (z required for 3D)
c = cross(a, b)             # 3D cross product
\`\`\`

### Multitasking (async/await, v3.3+)
\`\`\`python
from pybricks.tools import multitask, run_task

async def task_a():
    await motor_a.run_angle(500, 360)

async def task_b():
    await motor_b.run_angle(500, 180)

async def main():
    result = await multitask(task_a(), task_b())              # wait for ALL, returns tuple of results
    result = await multitask(task_a(), task_b(), race=True)    # wait for FIRST, cancel rest

run_task(main())  # entry point; cannot be nested — await it without run_task for blocking
\`\`\`
Any \`await\`-prefixed method is a real coroutine only inside \`run_task\`. Outside \`run_task\`, \`await\` is optional — calls behave as blocking.

---

## Messaging (pybricks.messaging)

### BLERadio — connectionless broadcast/observe (v4.0, replaces old Mailbox classes)
\`\`\`python
from pybricks.messaging import BLERadio

radio = BLERadio(broadcast_channel=1, observe_channels=[1])
await radio.broadcast(data)   # int, float, str, bytes, bool, or list/tuple of these
# Size limit: 26 bytes. bool=1B, float=5B, int=2-5B, str/bytes=len+1B
data = radio.observe(channel)   # last-observed value, or None if nothing in last second
radio.signal_strength(channel)  # dBm; ~-40=near, ~-70=far; -128 if nothing in last second
\`\`\`

Broadcast example:
\`\`\`python
radio = BLERadio(broadcast_channel=1)
while True:
    radio.broadcast((left_motor.angle(), right_motor.angle()))
    wait(100)   # broadcasts go out every 100ms regardless of call frequency
\`\`\`

Observe example:
\`\`\`python
radio = BLERadio(observe_channels=[1])
while True:
    data = radio.observe(1)
    if data is not None:
        left_angle, right_angle = data
        left_motor.track_target(left_angle)
        right_motor.track_target(right_angle)
    wait(100)
\`\`\`

### AppData — raw data exchange with Pybricks Code host app (vision sensor smart modes)
\`\`\`python
from pybricks.messaging import AppData
app = AppData(modes=[(mode_number, buffer_size), ...])  # mode 0-255, buffer size in bytes
app.get_bytes(mode, index=None)         # whole buffer or single byte
await app.write_bytes(data)            # send raw bytes to host
await app.configure(mode, parameter, value)  # wrapper: prepends [0x01, mode, parameter] header
app.close()                            # releases buffer; also on garbage collection
\`\`\`

---

## I/O Devices (pybricks.iodevices)

\`\`\`python
from pybricks.iodevices import (
    PUPDevice,   # Generic Powered Up device — read raw mode data
    UARTDevice,  # Generic serial UART (wired or wireless)
    I2CDevice,   # Generic I²C bus (Technic-class hub only)
    AnalogSensor,# Raw analog voltage (Technic-class hub only)
    XboxController, # USB Xbox controller (Technic-class hub only)
)
\`\`\`

---

## Exceptions and Error Handling

\`\`\`python
# OSError raised by hub firmware (e.g., no motor on port). Check uerrno:
from uerrno import ENODEV
try:
    motor = Motor(Port.A)
except OSError as ex:
    if ex.errno == ENODEV:
        print("No motor on this port.")
    else:
        print("Some other OSError:", ex)

# SystemExit — raised when stop button pressed. Catch for cleanup:
try:
    while True:
        wait(100)
except SystemExit:
    print("Stop button pressed — cleaning up.")

# KeyboardInterrupt — raised by Ctrl+C in REPL terminal (keeps global variables accessible)
# RuntimeError, ValueError, TypeError raised by various API misuse
\`\`\`

---

## Units and Conventions

| Quantity | Unit | Notes |
|---|---|---|
| Time | ms | Milliseconds |
| Angle | deg | 360 = full rotation |
| Angular speed | deg/s | 1 rpm = 6 deg/s |
| Distance | mm | 1 inch = 25.4 mm |
| Linear speed | mm/s | |
| Percentage | % | 0–100 |
| Force | N | |
| Torque | mNm | Millinewtonmeter |
| Voltage | mV | Millivolts |
| Current | mA | Milliamps |

### Robot Reference Frame
- X+ = Forward
- Y+ = Left
- Z+ = Up

### MicroPython built-ins available
\`umath\`, \`urandom\`, \`ujson\`, \`uio\`, \`ustruct\`, \`uerrno\`, \`uselect\`, \`micropython\`
Standard: \`print\`, \`len\`, \`range\`, \`list\`, \`dict\`, \`tuple\`, \`set\`, \`int\`, \`float\`, \`str\`, \`bytes\`, \`bool\`, \`open\`, exceptions, etc.

> **Note:** BOOST Move Hub does NOT support floats — all values must be integers on that hub.
> **Note (v4.0):** BluetoothMailbox/TextMailbox/NumericMailbox/LogicMailbox are PRE-v4.0 API, not in current stable docs. Use \`BLERadio\` instead.

---

## Key Design Notes

1. \`await\` prefix = supports multitasking. Without \`run_task\`, \`await\` is optional and calls behave as blocking.
2. \`wait=True\` (default) on motor/drive commands blocks until done. Use \`wait=False\` for parallel, then poll \`motor.done()\`.
3. \`then=Stop.HOLD\` is the default stop behavior. Use \`Stop.COAST\` on the last maneuver to let robot coast freely.
4. \`gears\` on Motor: all speed/angle values are in OUTPUT shaft terms, auto-compensated by ratio.
5. \`positive_direction\` sets motors so positive = "forward" in your robot's logic.
6. DriveBase positive distance = forward. Positive angle/turn_rate = clockwise from above (right turn).
7. Let the hub sit still for 1s at startup — it auto-calibrates the gyro when stationary.
8. \`hub.system.storage\` persists 512B across power cycles, cleared on firmware update.
9. \`open\` in MicroPython: \`open('file.py')\` for reading (current directory is hub's filesystem, not the IDE).
10. When using \`DriveBase\` with \`use_gyro(True)\`, use \`drive.reset()\` instead of \`hub.imu.reset_heading()\` to reset the heading.
\`\`\``;
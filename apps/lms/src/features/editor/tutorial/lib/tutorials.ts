import type { Node, Edge } from "@xyflow/react";
import { BOARDS, getBoard, type BoardId } from "@/entities/board";
import { pinDefaults, SIMPLE_SENSORS } from "@/entities/node/lib/blockDefaults";
import { collegeDemos } from "./collegeDemos";

export interface TutorialStep {
  id: string;
  title: string;
  description: string;
  actionType: "add_node" | "connect" | "edit_field";
  nodeType?: string;
  nodeLabel?: string;
  /** Minimum count of this nodeType required before step completes */
  minCount?: number;
  sourceType?: string;
  sourceHandle?: string;
  targetType?: string;
  targetHandle?: string;
  sourceId?: string;
  targetId?: string;
  nodeId?: string;
  fieldName?: string;
  fieldValue?: any;
  fieldLabel?: string;
}

export interface Tutorial {
  id: string;
  title: string;
  description: string;
  difficulty: "Easy" | "Medium" | "Hard";
  board: string;
  components: string[];
  nodes: Node[];
  edges: Edge[];
  steps: TutorialStep[];
}

/**
 * What a freshly dropped block has on a board, per block type. Guided mode asks
 * for a field edit only where the example differs from these, so the pins come
 * from the same per-board table the blocks themselves use (blockDefaults.ts).
 */
function blockDefaults(boardId: BoardId): Record<string, Record<string, unknown>> {
  const P = pinDefaults(boardId);
  const ultrasonic = { port: "1", trigPin: P.trig, echoPin: P.echo, varName: "distance", sendToViz: true };
  const simpleSensors = Object.fromEntries(Object.entries(SIMPLE_SENSORS).map(
    ([type, s]) => [type, { pin: P[s.pin], mode: "digital", varName: s.varName, sendToViz: true }]));
  return {
    ...simpleSensors,
    forever_loop:        { sleepEnabled: false, sleepMs: 1000 },
    gpio_pin:            { pin: P.gpio, mode: "OUT" },
    pin_write:           { port: "1", pin: P.write, value: false },
    pin_read:            { port: "1", pin: P.read, varName: "value" },
    pwm:                 { pin: P.pwm, freq: 1000, duty: 512 },
    adc:                 { pin: P.analog, varName: "value" },
    push_button:         { port: "1", pin: P.read, varName: "value" },
    buzzer_tone:         { port: "1", pin: P.buzzer, tone: "1" },
    led:                 { pin: P.led, state: true },
    relay:               { pin: P.relay, state: true, activeLow: false },
    neopixel_led:        { numLeds: 8, brightness: 50, color: "#ff0000" },
    neopixel_rgb:        { pin: 45, brightness: 50, red: 255, green: 0, blue: 0 },
    print:               { text: "'Hello world'" },
    variable:            { name: "x", value: 0 },
    sleep:               { seconds: 1 },
    ultrasonic,
    ultrasonic_sensor:   ultrasonic, // old name of the same block
    analog_sensor:       { pin: P.analog, varName: "analog_val", sendToViz: true },
    touch_sensor:        { port: "1", pin: P.touch, varName: "touch_value" },
    soil_moisture:       { port: "1", pin: P.soil, varName: "value", sendToViz: true },
    dht11:               { pin: P.dht, tempVar: "temperature", humVar: "humidity", sendToViz: true },
    rfid_reader:         { ssPin: P.rfidSs, rstPin: P.rfidRst, varName: "card_uid" },
    ir_receiver:         { port: "1", pin: 5, varName: "ir_cmd" },
    ir_sensor:           { port: "1", pin: P.ir, varName: "ir_value" },
    four_channel_touch:  { port: "1", pin1: 4, pin2: 5, pin3: 6, pin4: 7, t1: "touch1", t2: "touch2", t3: "touch3", t4: "touch4" },
    if_else:             { left: "", op: "==", right: 0 },
    map_range:           { value: "", fromMin: 0, fromMax: 4095, toMin: 0, toMax: 180, varName: "mapped_value" },
    servo_motor:         { servoPort: "S1", angle: 90 },
    // What a fresh block shows (DCMotorNodes.tsx), so guided mode asks for every changed motor setting.
    dc_motor_single:     { motorPort: "L1", speed: 50, speedVar: "", direction: "Forward" },
    multi_motor_controller: {
      syncMode: false, pairMode: false,
      l1speed: 50, l1dir: "Forward", l1speedVar: "", l2speed: 50, l2dir: "Forward", l2speedVar: "",
      r1speed: 50, r1dir: "Forward", r1speedVar: "", r2speed: 50, r2dir: "Forward", r2speedVar: "",
      leftSpeed: 50, rightSpeed: 50, leftDir: "Forward", rightDir: "Forward", leftSpeedVar: "", rightSpeedVar: "",
    },
    oled_display:        { mode: "text", line1: "", line2: "", driver: false },
    lcd_16x2:            { address: "0x27", line1: "Hello", line2: "World", backlight: true },
    ble_mode:            { deviceName: "ESP32-BLE", rawVarName: "ble_data", enableCmdMap: true, enableTx: false, txVarName: "ble_tx" },
  };
}

const FIELD_LABELS: Record<string, string> = {
  speedVar:     "Speed Variable",
  syncMode:     "Sync all",
  pairMode:     "View L/R",
  l1speed:      "L1 Speed", l1dir: "L1 Direction", l1speedVar: "Speed Variable",
  leftSpeed:    "Left Speed", rightSpeed: "Right Speed",
  leftDir:      "Left Direction", rightDir: "Right Direction",
  leftSpeedVar: "Left Speed Variable", rightSpeedVar: "Right Speed Variable",
  port:         "Port",
  pin:          "Pin Number",
  varName:      "Variable Name",
  name:         "Variable Name",
  value:        "Value",
  left:         "Condition Variable",
  right:        "Condition Value",
  op:           "Operator",
  angle:        "Servo Angle",
  seconds:      "Sleep Duration",
  brightness:   "Brightness",
  color:        "Color",
  red:          "Red Value",
  green:        "Green Value",
  blue:         "Blue Value",
  speed:        "Speed",
  direction:    "Direction",
  numLeds:      "Number of LEDs",
  line1:        "Line 1 Text",
  line2:        "Line 2 Text",
  deviceName:   "BLE Device Name",
  rawVarName:   "Receive Variable",
  in1:          "IN1 Pin",
  in2:          "IN2 Pin",
  enPin:        "Enable Pin",
  servoPort:    "Servo Port",
  motorPort:    "Motor Port",
  mode:         "Mode",
  state:        "State",
  activeLow:    "Active Low",
  sleepEnabled: "Loop Delay",
  sleepMs:      "Loop Delay (ms)",
  text:         "Text",
  trigPin:      "Trig Pin",
  echoPin:      "Echo Pin",
  ssPin:        "SS / SDA Pin",
  rstPin:       "RST Pin",
  tempVar:      "Temperature Variable",
  humVar:       "Humidity Variable",
  sendToViz:    "Send to Viz",
  address:      "I2C Address",
};

// ─── Built-in Tutorial Definitions ───────────────────────────────────────────

export function makeTutorial(
  id: string,
  title: string,
  description: string,
  difficulty: Tutorial["difficulty"],
  components: string[],
  nodes: Node[],
  edges: Edge[],
  boardId: BoardId = "kokoon"
): Tutorial {
  return {
    id,
    title,
    description,
    difficulty,
    board: BOARDS[boardId].label,
    components,
    nodes,
    edges,
    steps: generateStepsFromFlow(nodes, edges, boardId),
  };
}

// ─── Kokoon robot projects ───────────────────────────────────────────────────
// Layout: every block on its own row, top to bottom in the order the program
// runs; If/Else and command branches step one column right. Motor and servo
// blocks are tall and take two rows. Setup blocks sit above the Forever Loop
// and everything else below it, because the generators order roots by y.
const at = (col: number, row: number) => ({ x: 100 + col * 300, y: 100 + row * 190 });

// Buttons: Sensor Port 1 is GPIO 4 / 5, Sensor Port 2 is GPIO 1 / 2 (the generator reads `pin`).
const button = (id: string, row: number, n: 0 | 1 | 2 | 3, varName: string): Node =>
  ({ id, type: "push_button", position: at(1, row), data: { port: n < 2 ? "1" : "2", pin: [4, 5, 1, 2][n], varName } });
const pressed = (id: string, col: number, row: number, left: string): Node =>
  ({ id, type: "if_else", position: at(col, row), data: { left, op: "==", right: 1 } });
const setVar = (id: string, col: number, row: number, name: string, value: number | string): Node =>
  ({ id, type: "variable", position: at(col, row), data: { name, value } });

// ─── RC Car ───────────────────────────────────────────────────────────────────
// Hold forward: L1 and R1 forward. Hold backward: both reverse. Neither: brake.
// Speed is 70, not 80: the guided steps only ask for values that differ from the
// blockDefaults() table above, which lists 80, while a fresh block really starts at 50.
const wheel = (id: string, col: number, row: number, motorPort: "L1" | "R1", direction: string): Node =>
  ({ id, type: "dc_motor_single", position: at(col, row), data: direction === "Brake" ? { motorPort, direction } : { motorPort, speed: 70, direction } });

const rcCarNodes: Node[] = [
  { id: "car_n1", type: "forever_loop", position: at(0, 0), data: {} },
  button("car_n2", 1, 0, "fwd_btn"),
  button("car_n3", 2, 1, "bwd_btn"),
  pressed("car_n7", 1, 3, "fwd_btn"),
  wheel("car_n4", 2, 4, "L1", "Forward"),
  wheel("car_n5", 2, 6, "R1", "Forward"),
  pressed("car_n8", 2, 8, "bwd_btn"),
  wheel("car_n9", 3, 9, "L1", "Reverse"),
  wheel("car_n10", 3, 11, "R1", "Reverse"),
  wheel("car_n11", 3, 13, "L1", "Brake"),
  wheel("car_n12", 3, 15, "R1", "Brake"),
  { id: "car_n6", type: "sleep", position: at(1, 17), data: { seconds: 0.05 } },
];

const rcCarEdges: Edge[] = [
  { id: "car_e1", source: "car_n1", target: "car_n2", sourceHandle: "body" },
  { id: "car_e2", source: "car_n2", target: "car_n3" },
  { id: "car_e3", source: "car_n3", target: "car_n7" },
  { id: "car_e4", source: "car_n7", target: "car_n4", sourceHandle: "true" },
  { id: "car_e5", source: "car_n4", target: "car_n5" },
  { id: "car_e6", source: "car_n7", target: "car_n8", sourceHandle: "false" },
  { id: "car_e7", source: "car_n8", target: "car_n9", sourceHandle: "true" },
  { id: "car_e8", source: "car_n9", target: "car_n10" },
  { id: "car_e9", source: "car_n8", target: "car_n11", sourceHandle: "false" },
  { id: "car_e10", source: "car_n11", target: "car_n12" },
  { id: "car_e11", source: "car_n7", target: "car_n6" },
];

// ─── Tank ─────────────────────────────────────────────────────────────────────
// turbo held: speed 100, else 60. left only: pivot left. right only: pivot right.
// Both: straight ahead. Neither: brake.
const treads = (id: string, row: number, leftDir: string, rightDir: string): Node => ({
  id, type: "multi_motor_controller", position: at(3, row),
  data: { pairMode: true, leftSpeed: 60, leftSpeedVar: "speed", leftDir, rightSpeed: 60, rightSpeedVar: "speed", rightDir },
});

const tankNodes: Node[] = [
  { id: "tank_n1", type: "forever_loop", position: at(0, 0), data: {} },
  button("tank_n2", 1, 0, "left_btn"),
  button("tank_n3", 2, 1, "right_btn"),
  button("tank_n4", 3, 2, "turbo_btn"),
  pressed("tank_n7", 1, 4, "turbo_btn"),
  setVar("tank_n8", 2, 5, "speed", 100),
  setVar("tank_n9", 2, 6, "speed", 60),
  pressed("tank_n10", 1, 7, "left_btn"),
  pressed("tank_n11", 2, 8, "right_btn"),
  treads("tank_n12", 9, "Forward", "Forward"),
  treads("tank_n5", 11, "Reverse", "Forward"),
  pressed("tank_n13", 2, 13, "right_btn"),
  treads("tank_n14", 14, "Forward", "Reverse"),
  { id: "tank_n15", type: "multi_motor_controller", position: at(3, 16), data: { syncMode: true, l1speed: 0, l1dir: "Brake" } },
  { id: "tank_n6", type: "sleep", position: at(1, 18), data: { seconds: 0.05 } },
];

const tankEdges: Edge[] = [
  { id: "tank_e1", source: "tank_n1", target: "tank_n2", sourceHandle: "body" },
  { id: "tank_e2", source: "tank_n2", target: "tank_n3" },
  { id: "tank_e3", source: "tank_n3", target: "tank_n4" },
  { id: "tank_e4", source: "tank_n4", target: "tank_n7" },
  { id: "tank_e5", source: "tank_n7", target: "tank_n8", sourceHandle: "true" },
  { id: "tank_e6", source: "tank_n7", target: "tank_n9", sourceHandle: "false" },
  { id: "tank_e7", source: "tank_n7", target: "tank_n10" },
  { id: "tank_e8", source: "tank_n10", target: "tank_n11", sourceHandle: "true" },
  { id: "tank_e9", source: "tank_n11", target: "tank_n12", sourceHandle: "true" },
  { id: "tank_e10", source: "tank_n11", target: "tank_n5", sourceHandle: "false" },
  { id: "tank_e11", source: "tank_n10", target: "tank_n13", sourceHandle: "false" },
  { id: "tank_e12", source: "tank_n13", target: "tank_n14", sourceHandle: "true" },
  { id: "tank_e13", source: "tank_n13", target: "tank_n15", sourceHandle: "false" },
  { id: "tank_e14", source: "tank_n10", target: "tank_n6" },
];

// ─── BT Forklift ──────────────────────────────────────────────────────────────
// `speed` starts at 80 (set once, above the loop) and every drive block reads it.
// BLE command map:
//  cmd_0 "F" → Forward  (all 4 motors fwd at speed for 0.75 s then brake)
//  cmd_1 "B" → Backward (all 4 motors rev at speed for 0.75 s then brake)
//  cmd_2 "R" → Right    (left fwd + right rev at speed for 0.5 s, then brake)
//  cmd_3 "L" → Left     (left rev + right fwd at speed for 0.5 s, then brake)
//  cmd_4 "+" → Speed up (variable speed = 100)
//  cmd_5 "-" → Speed down (variable speed = 40)
//  cmd_6 "N" → NeoPixel LED strip (8 LEDs, cyan)
//  cmd_7 "O" → OLED status display
//  cmd_8 "U" → Fork up   (servo S1 → 0°)
//  cmd_9 "D" → Fork down (servo S1 → 90°)

const BT_CMD_MAP = [
  { trigger: "F", varName: "", value: "" },
  { trigger: "B", varName: "", value: "" },
  { trigger: "R", varName: "", value: "" },
  { trigger: "L", varName: "", value: "" },
  { trigger: "+", varName: "", value: "" },
  { trigger: "-", varName: "", value: "" },
  { trigger: "N", varName: "", value: "" },
  { trigger: "O", varName: "", value: "" },
  { trigger: "U", varName: "", value: "" },
  { trigger: "D", varName: "", value: "" },
];

// The BLE block is wide, so its command chains sit a little further right than one column.
const FK = 2.3;
const fkMotors = (id: string, row: number, data: Record<string, unknown>): Node =>
  ({ id, type: "multi_motor_controller", position: at(FK, row), data });
const fkDrive = (id: string, row: number, l1dir: string) =>
  fkMotors(id, row, { syncMode: true, l1speed: 80, l1speedVar: "speed", l1dir });
const fkTurn = (id: string, row: number, leftDir: string, rightDir: string) =>
  fkMotors(id, row, { pairMode: true, leftSpeed: 80, leftSpeedVar: "speed", leftDir, rightSpeed: 80, rightSpeedVar: "speed", rightDir });
const fkBrake = (id: string, row: number) => fkMotors(id, row, { syncMode: true, l1speed: 0, l1dir: "Brake" });
const fkSleep = (id: string, row: number, seconds: number): Node =>
  ({ id, type: "sleep", position: at(FK, row), data: { seconds } });

const forkliftNodes: Node[] = [
  // ── Setup + entry ──────────────────────────────────────────────────────────
  setVar("fk_n0", 0, 0, "speed", 80),
  { id: "fk_n1",  type: "forever_loop", position: at(0, 1), data: {} },
  { id: "fk_n2",  type: "ble_mode",     position: at(1, 2), data: {
    deviceName: "Forklift", rawVarName: "cmd", enableCmdMap: true,
    cmdMap: BT_CMD_MAP, enableTx: false, txVarName: "ble_tx",
  }},

  // ── 'F' / 'B': all 4 motors at speed, sleep 0.75 s, then brake ─────────────
  fkDrive("fk_n3", 3, "Forward"), fkSleep("fk_n4", 5, 0.75), fkBrake("fk_n5", 6),
  fkDrive("fk_n6", 8, "Reverse"), fkSleep("fk_n7", 10, 0.75), fkBrake("fk_n8", 11),

  // ── 'R' / 'L': spin on the spot at speed, sleep 0.5 s, then brake ──────────
  fkTurn("fk_n9", 13, "Forward", "Reverse"), fkSleep("fk_n10", 15, 0.5), fkBrake("fk_n9b", 16),
  fkTurn("fk_n11", 18, "Reverse", "Forward"), fkSleep("fk_n12", 20, 0.5), fkBrake("fk_n12b", 21),

  // ── Speed control: '+' / '-' ──────────────────────────────────────────────
  setVar("fk_n13", FK, 23, "speed", 100),
  setVar("fk_n14", FK, 24, "speed", 40),

  // ── NeoPixel LED strip: 'N' - 8 LEDs, cyan ───────────────────────────────
  { id: "fk_n15", type: "neopixel_led", position: at(FK, 25), data: { numLeds: 8, brightness: 80, color: "#00c8ff" } },

  // ── OLED status display: 'O' ──────────────────────────────────────────────
  { id: "fk_n16", type: "oled_display", position: at(FK, 27), data: { mode: "text", line1: "Forklift OK", line2: "BT Ready", driver: false } },

  // ── Fork servo: 'U' - S1 to 0°, 'D' - S1 to 90° ──────────────────────────
  { id: "fk_n17", type: "servo_motor", position: at(FK, 29), data: { servoPort: "S1", angle: 0  } },
  { id: "fk_n18", type: "servo_motor", position: at(FK, 31), data: { servoPort: "S1", angle: 90 } },
];

const forkliftEdges: Edge[] = [
  { id: "fk_e1",  source: "fk_n1",  target: "fk_n2",  sourceHandle: "body"  },

  // BLE 'F' → forward chain: motors → sleep → brake
  { id: "fk_e2",  source: "fk_n2",  target: "fk_n3",  sourceHandle: "cmd_0" },
  { id: "fk_e3",  source: "fk_n3",  target: "fk_n4"  },
  { id: "fk_e4",  source: "fk_n4",  target: "fk_n5"  },

  // BLE 'B' → backward chain: motors → sleep → brake
  { id: "fk_e5",  source: "fk_n2",  target: "fk_n6",  sourceHandle: "cmd_1" },
  { id: "fk_e6",  source: "fk_n6",  target: "fk_n7"  },
  { id: "fk_e7",  source: "fk_n7",  target: "fk_n8"  },

  // BLE 'R' → right turn: motors → sleep → brake
  { id: "fk_e8",  source: "fk_n2",  target: "fk_n9",  sourceHandle: "cmd_2" },
  { id: "fk_e9",  source: "fk_n9",  target: "fk_n10" },
  { id: "fk_e9b", source: "fk_n10", target: "fk_n9b" },

  // BLE 'L' → left turn: motors → sleep → brake
  { id: "fk_e10",  source: "fk_n2",  target: "fk_n11",  sourceHandle: "cmd_3" },
  { id: "fk_e11",  source: "fk_n11", target: "fk_n12"  },
  { id: "fk_e12b", source: "fk_n12", target: "fk_n12b" },

  // BLE '+' / '-' → speed variable
  { id: "fk_e12", source: "fk_n2",  target: "fk_n13", sourceHandle: "cmd_4" },
  { id: "fk_e13", source: "fk_n2",  target: "fk_n14", sourceHandle: "cmd_5" },

  // BLE 'N' → NeoPixel
  { id: "fk_e14", source: "fk_n2",  target: "fk_n15", sourceHandle: "cmd_6" },

  // BLE 'O' → OLED
  { id: "fk_e15", source: "fk_n2",  target: "fk_n16", sourceHandle: "cmd_7" },

  // BLE 'U'/'D' → servo
  { id: "fk_e16", source: "fk_n2",  target: "fk_n17", sourceHandle: "cmd_8" },
  { id: "fk_e17", source: "fk_n2",  target: "fk_n18", sourceHandle: "cmd_9" },
];

// ─── Turret ───────────────────────────────────────────────────────────────────
// pan and tilt start at 90 (set once, above the loop). Each button steps its
// angle by 5 per pass, held inside 0 to 180. Pan servo on S1, tilt servo on S2.
const turretNodes: Node[] = [
  setVar("tur_n9", 0, 0, "pan", 90),
  setVar("tur_n10", 0, 1, "tilt", 90),
  { id: "tur_n1", type: "forever_loop", position: at(0, 2), data: {} },
  button("tur_n2", 3, 0, "pan_left"),
  button("tur_n3", 4, 1, "pan_right"),
  button("tur_n5", 5, 2, "tilt_up"),
  button("tur_n6", 6, 3, "tilt_down"),
  pressed("tur_n11", 1, 7, "pan_left"),
  setVar("tur_n12", 2, 8, "pan", "max(0, pan - 5)"),
  pressed("tur_n13", 1, 9, "pan_right"),
  setVar("tur_n14", 2, 10, "pan", "min(180, pan + 5)"),
  { id: "tur_n4", type: "servo_motor", position: at(1, 11), data: { servoPort: "S1", angle: "pan" } },
  pressed("tur_n15", 1, 13, "tilt_up"),
  setVar("tur_n16", 2, 14, "tilt", "min(180, tilt + 5)"),
  pressed("tur_n17", 1, 15, "tilt_down"),
  setVar("tur_n18", 2, 16, "tilt", "max(0, tilt - 5)"),
  { id: "tur_n7", type: "servo_motor", position: at(1, 17), data: { servoPort: "S2", angle: "tilt" } },
  { id: "tur_n8", type: "sleep", position: at(1, 19), data: { seconds: 0.05 } },
];

const turretEdges: Edge[] = [
  { id: "tur_e1", source: "tur_n1", target: "tur_n2", sourceHandle: "body" },
  { id: "tur_e2", source: "tur_n2", target: "tur_n3" },
  { id: "tur_e3", source: "tur_n3", target: "tur_n5" },
  { id: "tur_e4", source: "tur_n5", target: "tur_n6" },
  { id: "tur_e5", source: "tur_n6", target: "tur_n11" },
  { id: "tur_e6", source: "tur_n11", target: "tur_n12", sourceHandle: "true" },
  { id: "tur_e7", source: "tur_n11", target: "tur_n13" },
  { id: "tur_e8", source: "tur_n13", target: "tur_n14", sourceHandle: "true" },
  { id: "tur_e9", source: "tur_n13", target: "tur_n4" },
  { id: "tur_e10", source: "tur_n4", target: "tur_n15" },
  { id: "tur_e11", source: "tur_n15", target: "tur_n16", sourceHandle: "true" },
  { id: "tur_e12", source: "tur_n15", target: "tur_n17" },
  { id: "tur_e13", source: "tur_n17", target: "tur_n18", sourceHandle: "true" },
  { id: "tur_e14", source: "tur_n17", target: "tur_n7" },
  { id: "tur_e15", source: "tur_n7", target: "tur_n8" },
];

/** Guided steps for a flow. `boardId` picks the block defaults the flow is compared against. */
export function generateStepsFromFlow(nodes: Node[], edges: Edge[], boardId: BoardId = getBoard().id): TutorialStep[] {
  const DEFAULTS = blockDefaults(boardId);
  const steps: TutorialStep[] = [];
  let stepCounter = 1;

  const placedNodeIds = new Set<string>();
  const connectedEdgeIds = new Set<string>();

  const getNode = (id: string) => nodes.find((n) => n.id === id);

  const getReadableLabel = (type: string) =>
    type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  // Pre-count how many nodes of each type exist so we can number duplicates
  const nodeTypeTotals: Record<string, number> = {};
  for (const n of nodes) {
    const t = n.type || "";
    nodeTypeTotals[t] = (nodeTypeTotals[t] || 0) + 1;
  }
  const nodeTypeCurrentIdx: Record<string, number> = {};

  const queuePlaceNode = (node: Node) => {
    if (placedNodeIds.has(node.id)) return;
    placedNodeIds.add(node.id);

    const t = node.type || "";
    nodeTypeCurrentIdx[t] = (nodeTypeCurrentIdx[t] || 0) + 1;
    const count = nodeTypeCurrentIdx[t];
    const total = nodeTypeTotals[t] || 1;

    const label = getReadableLabel(t);
    const suffix = total > 1 ? ` #${count}` : "";
    steps.push({
      id: `step_${stepCounter++}`,
      title: `Place a ${label}${suffix} block`,
      description: `Drag the "${label}" block from the sidebar panel onto the canvas. ${total > 1 ? `(This is block ${count} of ${total} of this type.)` : ""}`.trim(),
      actionType: "add_node",
      nodeType: node.type,
      nodeLabel: label,
      nodeId: node.id,
      minCount: count,
    });

    if (node.data) {
      const defaultsForType = DEFAULTS[node.type || ""] || {};
      for (const key of Object.keys(node.data)) {
        const targetVal = node.data[key];
        const defaultVal = defaultsForType[key];
        // Skip complex objects (cmdMap arrays, etc.) - only simple primitives
        if (typeof targetVal === "object" && targetVal !== null) continue;
        if (defaultVal !== undefined && String(targetVal) !== String(defaultVal)) {
          const fieldLabel = FIELD_LABELS[key] || key;
          const actionText = key === "port" || key === "direction" || key === "mode" ? "Select" : "Set";
          // Toggles: Pin Write shows 0 / 1, every other switch reads Off / On.
          const shown = typeof targetVal !== "boolean" ? targetVal : key === "value" ? Number(targetVal) : targetVal ? "On" : "Off";
          steps.push({
            id: `step_${stepCounter++}`,
            title: `${actionText} ${fieldLabel} to "${shown}" in ${label}${suffix}`,
            description: `Inside the ${label}${suffix} block, ${actionText.toLowerCase()} the "${fieldLabel}" field to "${shown}".`,
            actionType: "edit_field",
            nodeType: node.type,
            nodeLabel: label,
            nodeId: node.id,
            fieldName: key,
            fieldValue: targetVal,
            fieldLabel,
          });
        }
      }
    }
  };

  const queueConnect = (edge: Edge) => {
    if (connectedEdgeIds.has(edge.id)) return;
    connectedEdgeIds.add(edge.id);

    const src = getNode(edge.source);
    const tgt = getNode(edge.target);
    if (!src || !tgt) return;

    queuePlaceNode(src);
    queuePlaceNode(tgt);

    const srcReadable = getReadableLabel(src.type || "");
    const tgtReadable = getReadableLabel(tgt.type || "");
    const handleLabel = edge.sourceHandle ? `(${edge.sourceHandle} branch)` : "(bottom output)";

    steps.push({
      id: `step_${stepCounter++}`,
      title: `Connect ${srcReadable} to ${tgtReadable}`,
      description: `Connect the ${handleLabel} output of the ${srcReadable} block to the top input handle of the ${tgtReadable} block.`,
      actionType: "connect",
      sourceType: src.type,
      sourceHandle: edge.sourceHandle || undefined,
      targetType: tgt.type,
      targetHandle: edge.targetHandle || undefined,
      sourceId: edge.source,
      targetId: edge.target,
    });
  };

  const sortedNodes = [...nodes].sort((a, b) => a.position.y - b.position.y);

  for (const node of sortedNodes) {
    const outgoingEdges = edges.filter((e) => e.source === node.id);
    if (outgoingEdges.length > 0) {
      for (const edge of outgoingEdges) queueConnect(edge);
    } else {
      queuePlaceNode(node);
    }
  }

  for (const edge of edges) queueConnect(edge);

  return steps;
}

// ─── Built-in examples for the Kokoon board (the original default set) ───────
export const KOKOON_TUTORIALS: Tutorial[] = [
  makeTutorial(
    "builtin_rc_car",
    "RC Car Control",
    "Build a two-motor RC car on the board's own motor driver. Hold the forward button and both wheels (motor ports L1 and R1) drive forward, hold the backward button and both reverse, let go and the car brakes.",
    "Easy",
    ["push_button", "if_else", "dc_motor_single", "forever_loop"],
    rcCarNodes,
    rcCarEdges
  ),
  makeTutorial(
    "builtin_tank",
    "Tank / Tracked Robot",
    "Control a tank-style robot with independent left and right tread motors. Hold left to pivot left, hold right to pivot right, hold both to drive straight ahead, and let go to brake. A third button is turbo: it lifts the speed from 60 % to 100 % while held.",
    "Medium",
    ["push_button", "if_else", "variable", "multi_motor_controller", "forever_loop"],
    tankNodes,
    tankEdges
  ),
  makeTutorial(
    "builtin_forklift",
    "BT Forklift",
    "Control a Bluetooth forklift from your phone. Send commands to drive forward/backward (0.75 s bursts), turn, switch the drive speed between fast (100 %) and slow (40 %), control 8 NeoPixel LEDs, update an OLED display, and raise or lower the servo fork arm.",
    "Hard",
    ["ble_mode", "variable", "multi_motor_controller", "servo_motor", "neopixel_led", "oled_display", "forever_loop"],
    forkliftNodes,
    forkliftEdges
  ),
  makeTutorial(
    "builtin_turret",
    "Pan-Tilt Turret",
    "Control a two-axis camera or sensor turret. Four push buttons pan left/right and tilt up/down: while a button is held, its servo (pan on S1, tilt on S2) moves 5 degrees per step, and the angles stay between 0 and 180.",
    "Medium",
    ["push_button", "if_else", "variable", "servo_motor", "forever_loop"],
    turretNodes,
    turretEdges
  ),
];

/** Built-in examples for a board: college demos, or the Kokoon robot set. */
export function builtinTutorials(boardId: BoardId): Tutorial[] {
  return boardId === "kokoon" ? KOKOON_TUTORIALS : collegeDemos(boardId);
}

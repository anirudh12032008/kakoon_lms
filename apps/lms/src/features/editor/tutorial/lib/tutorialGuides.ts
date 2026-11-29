import type { TutorialGuide } from "./guide";

/*
 * Teaching notes for each built-in project, keyed by tutorial id.
 * One guide serves every board, so the text never names a pin or a
 * board-specific threshold: the wiring table and the blocks show those.
 * Wording, numbers and safety advice follow the study plan lessons (/learn).
 */

// ─── Shared wording ──────────────────────────────────────────────────────────

const UNPLUG = "Unplug the USB cable before you change any wire.";

const ECHO_DIVIDER =
  "HC-SR04: VCC to 5 V (it needs 5 V to work), GND to GND, TRIG to the trigger pin. On an Arduino Uno ECHO goes straight to the echo pin. " +
  "On an ESP32 ECHO is a 5 V signal and must never reach a pin directly: put a 1 kΩ resistor from ECHO to the echo pin and a 2 kΩ resistor from the echo pin to GND (5 V × 2 / 3 = 3.33 V). TRIG needs no divider.";

const LCD_POWER =
  "16x2 LCD backpack: GND to GND, SDA and SCL to the pins in the table, VCC to 5 V on an Arduino Uno. " +
  "On an ESP32, most backpacks are 5 V parts with pull-up resistors that would put 5 V on SDA and SCL: use an LCD module made for 3.3 V or a level shifter, or power the backpack from 3.3 V (safe, but the text is often faint). Never power it from 5 V with SDA and SCL wired straight to an ESP32. " +
  "If the backlight is on but the screen looks empty, turn the contrast screw on the backpack slowly before changing anything else.";

const BUZZER_RULE =
  "Buzzer: use a buzzer module (three pins, with its own transistor: VCC and GND to the supply, signal to the output pin in the table; on an ESP32 power it from 3.3 V) or a small active buzzer known to draw less than about 20 mA, longer leg (+) on the output pin and shorter leg on GND. A larger or unknown buzzer must go through a transistor, never straight onto a pin. It must be an active buzzer: a passive one stays silent on a steady HIGH.";

const RELAY_POWER =
  "Relay module, control side: VCC to the board's 5 V pin, GND to GND, IN to the output pin in the table. " +
  "On an ESP32, first power the module and measure from GND to IN with IN connected to nothing: if the reading is above 3.3 V, do not connect it, and use a module sold for 3.3 V logic. " +
  "If your module switches on when IN is LOW, set the Relay block's Active low option to Yes.";

const NO_MAINS =
  "The relay switches only a low-voltage DC load fed from its own adapter or battery pack. Never connect mains electricity to it: nothing in this course uses mains, and mains can kill.";

const THRESHOLD_SCALE =
  "The number filled in is only a starting guess for your board: the Arduino Uno's 10-bit ADC reads 0 to 1023 and the ESP32's 12-bit ADC reads 0 to 4095, so the same voltage gives a number about four times bigger on the ESP32.";

const HYSTERESIS_HOW =
  "put a second If/Else in the false branch that changes back only past a second number some distance away, and leave that second If/Else's false branch empty so readings inside the band change nothing";

// ─── Guides ──────────────────────────────────────────────────────────────────

export const TUTORIAL_GUIDES: Record<string, TutorialGuide> = {
  // ── College demos ─────────────────────────────────────────────────────────

  demo_street_light: {
    goal: "Build a street light that switches an LED on when your light sensor says it is dark and off again when the light comes back.",
    concepts: ["voltage divider", "analog input", "threshold", "if / else"],
    parts: [
      "Arduino Uno or ESP32 DevKit and its USB cable",
      "LDR (light dependent resistor)",
      "10 kΩ resistor",
      "LED and 220 Ω to 330 Ω resistor (optional if the LED pin is the board's own LED)",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} The LDR and the 10 kΩ resistor make a voltage divider: one LDR leg to 3.3 V on an ESP32 or 5 V on an Arduino Uno (an LDR has no polarity), the other leg to a free breadboard row, the 10 kΩ resistor from that row to GND, and a jumper from that middle row to the analog pin in the table. ` +
      "On an ESP32 never power the divider from 5 V: no ESP32 pin may see more than 3.3 V. " +
      "An external LED goes from the output pin through a 220 Ω to 330 Ω resistor to its longer leg, with the shorter leg to GND. Never leave the resistor out.",
    blockNotes: {
      street_1:
        "Everything joined to the body runs again and again for as long as the board has power. The 200 ms loop delay measures the light about five times a second, quick enough that the lamp reacts as soon as you cover the sensor and slow enough to keep the live chart readable.",
      street_2:
        "Reads the voltage at the middle of your divider and stores it as a number in the variable light. With the LDR to the supply and the 10 kΩ resistor to ground, more light gives a bigger number. It also sends every reading to the live chart, which is the tool you use to choose a threshold.",
      street_3:
        `Asks on every pass whether light is below the threshold; below, because in this divider darkness gives the low readings. ${THRESHOLD_SCALE} Replace it with the middle of the gap between your own dark and room light readings.`,
      street_4:
        "The true branch runs only when it is dark and switches the lamp on. An output keeps the state it was last given, so the LED stays lit through every dark pass of the loop.",
      street_5:
        "The false branch switches the lamp off whenever the reading is back above the threshold. Without it the LED would come on at dusk and never go off again, because nothing else ever tells it to.",
    },
    observe: [
      "The live chart shows light falling when you cover the LDR with your hand and rising when you uncover it.",
      "The LED comes on within a fraction of a second of covering the sensor and goes off when you uncover it.",
      "Hold your hand so the reading sits right on the threshold and the LED flickers: the wobble in the reading carries it back and forth across the line.",
    ],
    tryNext: [
      "Record the lowest and highest readings with the LDR covered and in room light, then set the threshold to the middle of the gap and test it with a phone torch and a half covered sensor.",
      `Stop the flicker with hysteresis: switch on below one number and ${HYSTERESIS_HOW}.`,
      "Add a second LED on another output pin that lights only when it is very dark, using a second If/Else with a lower threshold.",
    ],
    hints: [
      "Which block turns the amount of light into a number?",
      "The lamp has two states, so the program has to choose between two paths. Which block does that?",
      "Join a Light Sensor block to the Forever Loop's body, then an If/Else below it that compares light with a number using <.",
      "In the If/Else put light < and the starting number. True branch: an LED block set to On. False branch: an LED block set to Off.",
    ],
    lesson: "b5-voltage-divider-and-ldr",
    minutes: 25,
  },

  demo_smart_dustbin: {
    goal: "Build a touch-free dustbin whose servo swings the lid open when a hand comes within 15 cm and closes it when the hand has gone.",
    concepts: ["sense, decide, act", "ultrasonic distance", "servo angle", "if / else"],
    parts: [
      "HC-SR04 ultrasonic sensor",
      "SG90 servo",
      "1 kΩ and 2 kΩ resistors (ESP32 only, for the echo divider)",
      "a small bin with a lid, and card or tape to join the servo arm to it",
      "4 x AA battery pack for the servo, if the board restarts when it moves",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} ${ECHO_DIVIDER} ` +
      "Servo: brown or black wire to GND, red wire to 5 V, orange or yellow signal wire to the servo pin in the table. Never connect the servo's red wire to a GPIO pin. " +
      "If the board restarts or the distance readings jump when the lid moves, give the servo its own 4 x AA pack and join the pack's negative terminal to the board's GND. Keep fingers clear of the arm when the program starts.",
    blockNotes: {
      bin_1:
        "Runs the sense, decide, act cycle forever. The 200 ms loop delay measures about five times a second, which feels instant to a hand and leaves plenty of time for each echo to die away before the next measurement.",
      bin_2:
        "Sends a 10 µs pulse on TRIG, times how long ECHO stays HIGH and turns that into centimetres in the variable distance (distance = 0.0343 × echo time in µs / 2). If no echo comes back in time it reports 400, meaning nothing in range. Every reading goes to the live chart.",
      bin_3:
        "Asks whether distance is less than 15 cm, which counts as a hand. The limit is in real centimetres, so it is the same on both boards, but your bin may need another number: read the chart with nothing nearby and with a hand where a person would hold it, and pick a value between. A reading of 400 is not less than 15, so 'no information' keeps the lid closed, which is the safe choice.",
      bin_4:
        "The true branch sends the servo on the port shown on the block to 90°: lid open. How far the arm must turn depends on how it is joined to the lid, so start with a small angle and increase it, so the servo never drives the lid against a stop.",
      bin_5:
        "The false branch sends the same servo back to 0°: lid closed. It runs on every pass without a hand, so the lid is held shut rather than left wherever it happened to stop.",
    },
    observe: [
      "The live chart shows distance following your hand, and jumping to 400 when nothing is in front of the sensor.",
      "The lid opens when your hand comes closer than 15 cm and closes again when you take it away.",
      "Hold your hand right at the limit and the lid chatters open and shut, because the reading wobbles by a centimetre across the line.",
    ],
    tryNext: [
      "Add a Sleep block of 2 seconds after the servo block in the true branch, so the lid stays open for a moment and stops flapping.",
      `Add hysteresis instead: open below 15 cm and close only above 25 cm. Keep the true branch as it is, then ${HYSTERESIS_HOW}.`,
      "Add an LED that lights while the lid is open: an LED block set to On in the true branch and one set to Off in the false branch.",
    ],
    hints: [
      "Which block can tell how far away your hand is?",
      "The lid has two positions. Which block decides which one to use?",
      "Join an Ultrasonic block to the loop body, then an If/Else that tests distance < 15.",
      "True branch: a Servo Motor block at 90. False branch: a Servo Motor block at 0 on the same servo port.",
    ],
    lesson: "b6-smart-dustbin",
    minutes: 35,
  },

  demo_room_climate: {
    goal: "Build a room monitor that reads temperature and humidity every two seconds and shows both on a 16x2 LCD and in the live charts.",
    concepts: ["digital sensor data", "I2C display", "variables in text", "sampling rate"],
    parts: [
      "DHT11 temperature and humidity module (three pins)",
      "16x2 LCD with I2C backpack",
      "level shifter or 3.3 V LCD module (ESP32 only, see the wiring note)",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} DHT11 module: + or VCC to 3.3 V on an ESP32 or 5 V on an Arduino Uno, - to GND, and the data pin (often marked S, OUT or DATA) to the pin in the table. Read the labels, because the pin order differs between makers. ` +
      "On an ESP32 always power the DHT11 from 3.3 V: its data line rests at its supply voltage. A bare four-legged DHT11 also needs a 10 kΩ pull-up from the data leg to the supply; the three-pin module already has it. " +
      LCD_POWER,
    blockNotes: {
      room_1:
        "The loop pauses two seconds on every pass. A DHT11 can give a fresh reading only about once a second, so two seconds stays safely inside its limit, and the LCD is redrawn slowly enough to read without flicker.",
      room_2:
        "Asks the DHT11 for a new measurement and stores the answers in temperature (degrees Celsius) and humidity (percent relative humidity), and sends both to the live charts. The sensor only resolves whole degrees and is accurate to about 2 °C and 5 %, so a reading of 28 could really be 26 to 30.",
      room_3:
        "Clears the screen and writes both lines. Each name in curly braces, such as {temperature}, is replaced with that variable's current value. A line holds only 16 characters, spaces included, and the I2C Address setting must match your backpack, usually 0x27 or 0x3F.",
    },
    observe: [
      "Two live charts, one for temperature and one for humidity, each with a new point every two seconds.",
      "The LCD shows a line like 'Temp: 27 C' and a line like 'Hum:  60 %'. On the Arduino Uno the values appear as 27.00 because of how the number is stored, not because the sensor is more precise.",
      "Breathe gently on the sensor: humidity climbs within a few seconds and falls back slowly.",
      "If a reading fails, the Uno shows nan and the ESP32 program stops with an error in the serial terminal. Both mean the board did not hear the sensor: check the three wires.",
    ],
    tryNext: [
      "Change the two lines to your own wording and count the characters so each still fits in 16 columns.",
      "Add an If/Else after the LCD block that switches an LED on when humidity is above 70 and off otherwise.",
      "Add a Relay block that switches on above 30 °C, which turns this monitor into the fan control project.",
    ],
    hints: [
      "Which block gives you two numbers from one sensor?",
      "Which block puts text on the screen, and how do you drop a variable's value into that text?",
      "Join a DHT11 block to the loop body, then a 16x2 LCD block below it, and set the loop delay to 2000 ms.",
      "LCD line 1: Temp: {temperature} C. Line 2: Hum:  {humidity} %.",
    ],
    lesson: "b8-dht11",
    minutes: 30,
  },

  demo_plant_watering: {
    goal: "Build a watering system that reads a soil probe once a second and runs a pump through a relay while the soil is dry.",
    concepts: ["analog input", "dry threshold", "relay switching", "separate load supply"],
    parts: [
      "soil moisture probe with its module (VCC, GND, analog out)",
      "5 V relay module (single channel)",
      "small 5 V DC water pump with tubing",
      "separate 5 V DC adapter or battery pack for the pump",
      "diode such as a 1N4007 (flyback diode across the pump)",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} Soil probe: VCC to 3.3 V on an ESP32 or 5 V on an Arduino Uno, GND to GND, analog out to the analog pin in the table. ${RELAY_POWER} ` +
      "Test first with the pump disconnected: the relay should click as you move the probe between dry and wet soil. Then, with USB unplugged, wire the load side: the pump supply's positive to COM, NO to the pump's positive lead, and the pump's negative lead back to the supply's negative, with the diode across the pump's leads, striped end to positive. " +
      `${NO_MAINS} Keep the board and breadboard away from the water, and dry the probe after use: left powered in wet soil for days, its tracks corrode.`,
    blockNotes: {
      plant_1:
        "The loop checks the soil once a second. Soil dries over hours, so this is more than fast enough, and it keeps the relay from clicking more often than it needs to.",
      plant_2:
        "Reads the probe into the variable moisture and sends it to the live chart. With this probe a higher number means drier soil. This block has its own range: 0 to 65535 on the ESP32 (a 16-bit reading, unlike the other analog blocks) and 0 to 1023 on the Arduino Uno, so read the chart before choosing any number.",
      plant_3:
        "Asks whether moisture is above the dry threshold. The number filled in is only a starting guess for your board's range: push the probe into dry soil and then freshly watered soil, record the range in each, and put the threshold in the gap between them.",
      plant_4:
        "Dry soil: the true branch switches the relay on, which joins COM to NO and runs the pump. If the pump runs in wet soil and stops in dry soil, your module is active low: set the block's Active low option to Yes.",
      plant_5:
        "Wet enough: the false branch switches the relay off and the pump stops. This branch is what keeps the pot from overflowing, so it must never be left empty.",
    },
    observe: [
      "The live chart shows moisture falling when you push the probe into wet soil and rising in dry soil or in the air.",
      "The relay clicks and its indicator LED lights when the soil is dry, and clicks off when it is wet.",
      "With the pump connected, it runs until the soil around the probe is wet and then stops on its own.",
    ],
    tryNext: [
      "Find your own threshold: record the reading in a cup of dry soil and a cup of watered soil, and set the number in the middle of the gap.",
      "Water in short bursts: add a Sleep block of 3 seconds after the relay on block, then a Relay block set to Off, so the water has time to soak in before the next reading.",
      `Add hysteresis: start the pump above the dry threshold and ${HYSTERESIS_HOW}, so the pump stops only when the soil is properly wet.`,
    ],
    hints: [
      "Which block measures how wet the soil is?",
      "Does a dry pot give a bigger or a smaller number with this probe? That decides the comparison.",
      "Join a Soil Moisture block to the loop body, then an If/Else that tests moisture > the starting number.",
      "True branch: a Relay block set to On. False branch: a Relay block set to Off. Set the loop delay to 1000 ms.",
    ],
    lesson: "b7-relays-and-transistors",
    minutes: 40,
  },

  demo_gas_leak: {
    goal: "Build a gas alarm that sounds a buzzer and lights a warning LED while the MQ-2 reading is above the threshold you chose.",
    concepts: ["analog sensor module", "warm-up time", "threshold", "digital output pin"],
    parts: [
      "MQ-2 gas sensor module (VCC, GND, AO, DO)",
      "active buzzer module (three pins) or a small active buzzer under about 20 mA",
      "LED and 220 Ω to 330 Ω resistor",
      "1 kΩ and 2 kΩ resistors (ESP32 only, for the AO divider)",
      "cotton bud and a drop of hand sanitiser, for testing",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} MQ-2: VCC to 5 V on both boards, because the heater needs it, and GND to GND. On an Arduino Uno AO goes straight to the analog pin. On an ESP32 AO can rise to 5 V: put a 1 kΩ resistor from AO to the analog pin and a 2 kΩ resistor from the analog pin to GND. ` +
      "The heater draws about 150 mA and its metal cap gets hot: do not touch it and keep it away from paper and plastic. " +
      `${BUZZER_RULE} The warning LED goes from the LED pin through its 220 Ω to 330 Ω resistor to GND. ` +
      "This is a demonstration part, never a real gas or smoke alarm. Never release gas from a lighter or cylinder to test it.",
    blockNotes: {
      gas_1:
        "Runs once, before the loop, and makes the buzzer's pin an output so the Pin Write blocks can switch it. A plain output pin suits an active buzzer, which beeps by itself whenever its pin is HIGH.",
      gas_2:
        "Checks the air twice a second. A gas reading builds up over seconds, so 500 ms reacts quickly enough while keeping the chart easy to read.",
      gas_3:
        "Reads the module's analog output into the variable gas and sends it to the live chart. More gas lowers the heated element's resistance, so the reading rises. Wait a few minutes after power-up: the reading starts high and falls as the heater warms.",
      gas_4:
        `Asks whether gas is above the leak threshold. ${THRESHOLD_SCALE} Record the range in clean air after warm-up and with the sanitiser bud held a few centimetres away (on an ESP32 the AO divider scales both down), then put the line in the gap.`,
      gas_5:
        "Leak: sets the buzzer pin HIGH, so the active buzzer sounds. Many buzzer modules sound on LOW instead: if yours beeps in clean air and goes quiet on a leak, swap the values in the two Pin Write blocks.",
      gas_6:
        "Lights the warning LED as well, so the alarm can be seen as well as heard, for example in a noisy room. The LED and the buzzer sit in the same branch, so they always come on together.",
      gas_7:
        "Clear air: sets the buzzer pin LOW, so the buzzer stops. Without this block the alarm would keep sounding long after the air had cleared.",
      gas_8:
        "Switches the warning LED off once the reading has fallen back below the threshold. Each output switched on in the true branch has a matching off block here, so the LED and the buzzer always agree.",
    },
    observe: [
      "On the live chart the reading starts high and falls for the first few minutes while the heater warms up, then settles. A buzz during warm-up is a false alarm.",
      "Hold the sanitiser bud a few centimetres from the cap, never touching it: the reading rises within seconds.",
      "The buzzer and LED come on above the threshold and go off a little after you take the bud away and the reading falls.",
    ],
    tryNext: [
      "Add a Print block in the true branch with the text 'Gas detected!' (with the quotes), so the serial terminal logs every alarm.",
      "Make the alarm pulse: in the true branch, after the buzzer goes on, add Sleep 0.2 s, a Pin Write LOW on the buzzer pin and another Sleep 0.2 s.",
      `Add hysteresis so the alarm stops only when the air is properly clear: keep the true branch and ${HYSTERESIS_HOW}.`,
    ],
    hints: [
      "Which block reads the gas module, and which variable does it fill?",
      "The buzzer is on a plain pin. Which block prepares that pin once, before the loop?",
      "Put a GPIO Pin block (OUT) before the Forever Loop, then a Gas Sensor block and an If/Else testing gas > the starting number inside it.",
      "True branch: Pin Write 1 on the buzzer pin, then LED On. False branch: Pin Write 0 on the buzzer pin, then LED Off.",
    ],
    lesson: "b5-analog-sensor-modules",
    minutes: 30,
  },

  demo_pir_light: {
    goal: "Build an automatic light that switches a relay on while a PIR sensor sees someone moving and off when the room is empty.",
    concepts: ["digital sensor", "if / else", "hold time", "relay as an output"],
    parts: [
      "HC-SR501 PIR motion sensor module",
      "5 V relay module, or an LED and 220 Ω to 330 Ω resistor in its place",
      "small screwdriver for the PIR's adjusters",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} PIR module: power pin to 5 V (the common module needs about 5 V), ground to GND, output to the input pin in the table. Its output is typically about 3.3 V even when powered from 5 V, but modules vary: on an ESP32 measure it with a multimeter first, and put a voltage divider in the line if it is above 3.3 V. ` +
      `${RELAY_POWER} On an ESP32, use the LED in place of the relay unless your module passes that check. ` +
      "Leave the relay's screw terminals empty: its click and indicator light are your lamp. Never connect mains to it.",
    blockNotes: {
      pir_1:
        "Repeats the read, decide, act cycle. With a 200 ms delay the light follows the sensor about five times a second, so it responds as soon as the PIR output changes.",
      pir_2:
        "Reads the PIR's digital output into the variable motion: 1 while it reports movement, 0 otherwise, and sends it to the live chart. The sensor detects change, not presence, so someone sitting perfectly still becomes invisible to it after a while.",
      pir_3:
        "Tests motion == 1. A digital sensor gives only 0 or 1, so there is no threshold to tune and the block is the same on both boards.",
      pir_4:
        "Motion: switches the relay on, so it clicks and lights its indicator. How long it stays on after you stop moving is set by the hold time adjuster on the PIR, not by the program: the program simply copies the sensor's output.",
      pir_5:
        "No motion: switches the relay off. This else branch does the important job of turning the light off when the room is empty.",
    },
    observe: [
      "For the first 30 to 60 seconds after power-up the PIR may switch on and off by itself while it settles. Keep still and wait a minute before testing.",
      "The live chart shows motion stepping up to 1 when you wave and dropping back to 0 after the hold time.",
      "The relay clicks on when you move and clicks off a few seconds after you stop. Turn the hold time adjuster to its minimum while you experiment.",
    ],
    tryNext: [
      "Add a Print block in the true branch with the text 'Motion' (with the quotes), so the serial terminal logs each detection.",
      "Keep the light on for at least 5 seconds after each trigger: add a Sleep block of 5 seconds after the relay on block.",
      "Only light the room when it is dark: add a Light Sensor block, and inside the true branch use a second If/Else on light so the relay comes on only when both conditions hold.",
    ],
    hints: [
      "Which block notices movement, and what are the only two values it can give?",
      "What should happen when there is no motion? Something has to switch the light off.",
      "Join a PIR Motion block to the loop body, then an If/Else testing motion == 1.",
      "True branch: a Relay block set to On. False branch: a Relay block set to Off.",
    ],
    lesson: "b4-pir-motion",
    minutes: 25,
  },

  demo_rain_detector: {
    goal: "Build a rain detector that sounds a buzzer and prints 'Rain detected!' in the serial terminal when water lands on the sensor board.",
    concepts: ["analog sensor module", "falling reading", "threshold", "serial output"],
    parts: [
      "rain sensor board with its control module (VCC, GND, AO, DO)",
      "active buzzer module (three pins) or a small active buzzer under about 20 mA",
      "a cup of water or a spray bottle",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} Join the rain board to its control module with the pair of wires supplied, either way round. Module VCC to 3.3 V on an ESP32 or 5 V on an Arduino Uno, GND to GND, AO to the analog pin in the table. ${BUZZER_RULE} ` +
      "Only the rain board gets wet: keep the board, the breadboard and the control module dry, and dry the rain board after use, because its tracks corrode if left powered and wet.",
    blockNotes: {
      rain_1:
        "Runs once, before the loop, and makes the buzzer's pin an output. The Pin Write blocks inside the loop can only switch a pin that has been set up this way first.",
      rain_2:
        "Checks the board twice a second. That is fast enough to notice the first drops, and slow enough that the chart and the lines in the serial terminal stay readable.",
      rain_3:
        "Reads the control module's analog output into the variable rain and sends it to the live chart. Water drops bridge the metal tracks on the board and lower the resistance between them, so this reading falls when it rains.",
      rain_4:
        `Asks whether rain is below the wet threshold: below, not above, because this board reads lower when it is wet. ${THRESHOLD_SCALE} Record dry and wet readings and put the line in the gap.`,
      rain_5:
        "Wet: sets the buzzer pin HIGH, so the active buzzer sounds. If your module beeps while dry and goes quiet when wet, it sounds on LOW: swap the values in the two Pin Write blocks.",
      rain_6:
        "Prints Rain detected! in the serial terminal on every wet pass, so you can see exactly when the program made its decision. The quotation marks in the Text box make it a piece of text rather than a variable name.",
      rain_7:
        "Dry: sets the buzzer pin LOW, so the buzzer stops as soon as the board has dried enough to read above the threshold. Without this block the buzzer would keep sounding after the rain had stopped.",
    },
    observe: [
      "The live chart drops sharply when you sprinkle water on the board and climbs back slowly as it dries.",
      "The buzzer sounds while the board is wet, and 'Rain detected!' appears in the serial terminal twice a second.",
      "As the board dries the reading crosses the threshold and the buzzer may chatter for a moment before it stops.",
    ],
    tryNext: [
      "Add an LED that lights together with the buzzer: LED On in the true branch and LED Off in the false branch.",
      `Stop the chatter with hysteresis: keep the true branch and ${HYSTERESIS_HOW}.`,
      "Show 'Raining' or 'Dry' on a 16x2 LCD, with an LCD block in each branch of the If/Else.",
    ],
    hints: [
      "Which block reads the rain board? Watch its chart while you add a drop of water.",
      "Does the reading go up or down when the board is wet? Choose < or > to match.",
      "GPIO Pin (OUT) before the loop; inside it a Rain Sensor block, then an If/Else testing rain < the starting number.",
      "True branch: Pin Write 1 on the buzzer pin, then a Print block with 'Rain detected!'. False branch: Pin Write 0 on the buzzer pin.",
    ],
    lesson: "b5-analog-sensor-modules",
    minutes: 25,
  },

  demo_water_level: {
    goal: "Build a tank monitor that shows the water level reading on a 16x2 LCD and sounds a buzzer when the tank is nearly full.",
    concepts: ["analog sensor", "I2C display", "threshold", "digital output pin"],
    parts: [
      "water level sensor strip (+, -, S)",
      "16x2 LCD with I2C backpack",
      "active buzzer module (three pins) or a small active buzzer under about 20 mA",
      "a clear cup or small tank of water",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} Water level strip: + to 3.3 V on an ESP32 or 5 V on an Arduino Uno, - to GND, S to the analog pin in the table. Only the lower, striped part of the strip goes in the water: keep its connector, the breadboard and the board dry, and dry the strip after use. ` +
      `${LCD_POWER} ${BUZZER_RULE} ` +
      "On an ESP32 the program stops with an error in the serial terminal when no LCD is connected. To try the sensor and buzzer alone, delete the LCD block from your copy and join the Water Level Sensor block to the If/Else.",
    blockNotes: {
      water_1:
        "Runs once, before the loop, and makes the buzzer's pin an output. The Pin Write blocks inside the loop can only switch a pin that has been set up this way first.",
      water_2:
        "Measures once a second. A tank fills slowly, and redrawing the LCD once a second keeps it comfortable to read without flicker.",
      water_3:
        "Reads the strip into the variable water_level and sends it to the live chart. Deeper water joins more of the strip's tracks, so the reading rises as the tank fills. Treat it as higher or lower, not as millimetres: it also depends on how clean the water is.",
      water_4:
        "Clears the screen, writes Water level on the first line and the current reading on the second, because {water_level} in curly braces is replaced by the value. With the number on the screen you can find your threshold without a computer.",
      water_5:
        `Asks whether water_level is above the full threshold. ${THRESHOLD_SCALE} Record the reading with the strip dry and with water at the height you call full, and put the line between them.`,
      water_6:
        "Nearly full: sets the buzzer pin HIGH, so the buzzer warns you to stop the pump. If your module sounds on LOW, swap the values in the two Pin Write blocks.",
      water_7:
        "Below the mark: sets the buzzer pin LOW, so the warning stops as soon as the level drops. Without it the buzzer would keep sounding after you had poured some water away.",
    },
    observe: [
      "The LCD shows 'Water level' on the top line and a number underneath that grows as you lower the strip into the water.",
      "The live chart rises in steps as more of the strip goes under water.",
      "The buzzer sounds once the reading passes the threshold and stops when you lift the strip out.",
    ],
    tryNext: [
      "Put the label and the reading on one line, Level: {water_level}, and count the characters so it stays within 16.",
      "Show 'FULL' or 'Filling' on line 2: move the LCD block into the If/Else, with one LCD block in each branch.",
      "Add a Relay block that runs a pump while the level is below the mark (Relay On in the false branch) and stops it when full (Relay Off in the true branch).",
    ],
    hints: [
      "Three jobs: read the strip, show the number, warn when full. Which block does each?",
      "How do you get the reading into the LCD text?",
      "GPIO Pin (OUT) before the loop; inside it a Water Level Sensor block, then a 16x2 LCD block, then an If/Else.",
      "LCD line 2: {water_level}. If/Else: water_level > the starting number, Pin Write 1 on the buzzer pin when true, Pin Write 0 when false.",
    ],
    lesson: "b8-lcd-display",
    minutes: 35,
  },

  demo_distance_meter: {
    goal: "Build a distance meter that measures how far away an object is with an ultrasonic sensor and shows it in whole centimetres on a 16x2 LCD.",
    concepts: ["echo timing", "speed of sound", "variables", "I2C display"],
    parts: [
      "HC-SR04 ultrasonic sensor",
      "16x2 LCD with I2C backpack",
      "1 kΩ and 2 kΩ resistors (ESP32 only, for the echo divider)",
      "a ruler and a book or box to measure",
      "breadboard and jumper wires",
    ],
    wiring: `${UNPLUG} ${ECHO_DIVIDER} ${LCD_POWER}`,
    blockNotes: {
      dist_1:
        "Measures twice a second. That is fast enough to follow an object you move, and slow enough that the number on the LCD can be read instead of flickering, because an LCD is slow to change.",
      dist_2:
        "Sends a 10 µs pulse on TRIG, times how long ECHO stays HIGH and turns it into centimetres in distance (about 58 µs of echo for every centimetre). If no echo returns in time it reports 400, meaning nothing in range. Each reading goes to the live chart.",
      dist_3:
        "Stores the whole number part of distance in a new variable, cm, using int(distance). A value such as 23.47 would change in its last digits on every pass, and the sensor is only accurate to about a centimetre anyway. On the Arduino Uno the editor stores variables as decimals, so the screen still shows 23.00.",
      dist_4:
        "Writes Distance on the first line and the value of cm followed by the unit on the second. Even 400 cm fits easily in the 16 columns.",
    },
    observe: [
      "The live chart follows your hand as you move it towards and away from the sensor.",
      "The LCD shows the distance in centimetres. Check it against a ruler at 10, 20 and 30 cm: expect a centimetre or so of error.",
      "Point the sensor at nothing, a soft cushion or a surface at an angle and the screen shows 400: no echo came back. Closer than about 2 cm the reading is unreliable.",
    ],
    tryNext: [
      "Test the accuracy: hold a book at three measured distances, write down what the screen shows, and work out the error for each.",
      "Show 'Out of range' on line 2 when cm is 400 or more: add an If/Else after the variable block with an LCD block in each branch.",
      "Make a parking sensor: add a buzzer on a plain output pin that sounds when cm is less than 10.",
    ],
    hints: [
      "Which block measures distance, and what does it report when nothing is there?",
      "The raw distance has decimals. How could you keep only the whole number?",
      "Ultrasonic block in the loop body, then a Variable block named cm with the value int(distance), then a 16x2 LCD block.",
      "LCD line 1: Distance. Line 2: {cm} cm. Loop delay 500 ms.",
    ],
    lesson: "b6-ultrasonic-distance",
    minutes: 30,
  },

  demo_clap_switch: {
    goal: "Build a clap switch: each clap flips the LED, so one clap switches it on and the next switches it off.",
    concepts: ["state in a variable", "toggling", "debounce delay", "nested if / else"],
    parts: [
      "sound sensor module with a digital output (DO) and a sensitivity adjuster",
      "LED and 220 Ω to 330 Ω resistor (optional if the LED pin is the board's own LED)",
      "small screwdriver for the adjuster",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} Sound module: power pin to 3.3 V on an ESP32 or 5 V on an Arduino Uno, ground to GND, DO to the input pin in the table. On an ESP32 power it from 3.3 V, so its output can never rise above what the pin accepts. ` +
      "An external LED goes from the LED pin through a 220 Ω to 330 Ω resistor to its longer leg, shorter leg to GND. " +
      "After plugging USB back in, turn the module's adjuster until its indicator blinks on a clap but stays steady in a quiet room.",
    blockNotes: {
      clap_1:
        "Runs once, before the loop, and creates the variable lamp with the value 0: the lamp starts off. Because it sits outside the loop, lamp keeps its value from one pass to the next. A variable that remembers what a device is doing is called its state.",
      clap_2:
        "The loop runs every 10 ms, about a hundred times a second. A clap is over very quickly, so a slow loop could miss it completely.",
      clap_3:
        "Reads the module's DO output into the variable sound: 1 while a sound is louder than the level set by the adjuster, 0 otherwise. Send to Viz is switched off here, because a hundred values a second would flood the serial link.",
      clap_4:
        "Asks whether a sound was heard just now. If not, the empty false branch does nothing, which is correct: the lamp should keep whatever state it already has.",
      clap_5:
        "Flips the remembered state with lamp = 1 - lamp. If lamp is 0 it becomes 1, and if it is 1 it becomes 0, so the same block turns off into on and on into off.",
      clap_6:
        "Looks at the new value of lamp and chooses which LED block to run. Basing this decision on lamp, not on sound, means the LED always matches the remembered state.",
      clap_7:
        "lamp is 1: switches the LED on. It stays on through all the quiet passes that follow, because nothing switches it off until the next clap.",
      clap_8:
        "lamp is 0: switches the LED off. It stays off through the quiet passes until the next clap flips lamp again.",
      clap_9:
        "After a clap is handled the program waits 0.3 s, so the rest of the same clap, which makes the output flicker many times, is ignored. Too short and one clap flips the lamp twice; too long and a quick second clap is missed, so treat 0.3 s as a value to tune.",
    },
    observe: [
      "The module's indicator blinks at the moment you clap.",
      "One clap switches the LED on, the next switches it off. There is no live chart in this project, because the sound reading is not sent.",
      "A long continuous noise, such as music, flips the LED again and again, because the program asks 'is there sound now?' rather than 'did a sound just start?'.",
    ],
    tryNext: [
      "Tune the Sleep block: try 0.1 s and 0.6 s and note which value gives exactly one flip per clap in your room.",
      "Add a Print block after the lamp variable block with the text lamp (no quotes), so the serial terminal shows 0 or 1 after each clap.",
      "Add a Relay block that follows the LED: Relay On next to LED On and Relay Off next to LED Off.",
    ],
    hints: [
      "The program has to remember whether the lamp is on. Which block can hold a value between passes, and where should it start?",
      "A clap should flip the state. What sum turns 0 into 1 and 1 into 0?",
      "Variable lamp = 0 before the loop. In the loop: Sound Sensor, then If/Else sound == 1 with an empty false branch.",
      "True branch: Variable lamp = 1 - lamp, then If/Else lamp == 1 (LED On / LED Off), then Sleep 0.3. Loop delay 10 ms.",
    ],
    lesson: "b4-bounce-and-state",
    minutes: 30,
  },

  demo_traffic_signal: {
    goal: "Build a traffic signal that shows red for 5 seconds, green for 5 seconds and yellow for 2 seconds, again and again.",
    concepts: ["sequence", "delay", "digital outputs", "forever loop"],
    parts: [
      "red, yellow and green LEDs",
      "three 220 Ω to 330 Ω resistors, one per LED",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} Run one jumper from a GND pin to the breadboard's blue rail. Each LED gets its two legs in two different rows and its own 220 Ω to 330 Ω resistor from the row of its longer leg to a free row; a jumper then goes from the resistor to that LED's output pin in the table, and the shorter leg goes to the rail. ` +
      "The table lists the pins in the order the program uses them: red first, then green, then yellow. Three LEDs need three resistors: never share one between LEDs, and never leave one out.",
    blockNotes: {
      traffic_1:
        "Repeats the whole cycle forever. It has no loop delay of its own, because the Sleep blocks already set all the timing: one cycle takes 5 + 5 + 2 = 12 seconds.",
      traffic_2:
        "Switches the red LED on. The pin on the block chooses which LED it controls, and red is the first row of the wiring table. It stays on until a later block switches it off.",
      traffic_3:
        "Waits 5 seconds, which is how long red lasts. The delay after a step is how long that state lasts. While it waits the board does nothing else at all.",
      traffic_4:
        "Switches red off before green comes on, which guarantees that only one colour shows at a time. There is no wait between this block and the next, so the change looks instant.",
      traffic_5:
        "Switches the green LED on; its pin is the second row of the wiring table. Red is already off, so green is now the only light showing.",
      traffic_6:
        "Waits 5 seconds, so green lasts exactly as long as red. Change this number to give the road more or less time.",
      traffic_7:
        "Switches green off, ready for yellow. As with red, the off step comes before the next light goes on, so two colours never show together.",
      traffic_8:
        "Switches the yellow LED on; its pin is the third row of the wiring table. Yellow warns that red is coming next.",
      traffic_9:
        "Waits 2 seconds: yellow is the short warning before red returns. Each colour has its own Sleep block, which is what lets yellow be shorter than red and green.",
      traffic_10:
        "Switches yellow off. The loop then starts again at red, so the signal never shows two colours or none for more than an instant.",
    },
    observe: [
      "Red lights for 5 seconds, then green for 5 seconds, then yellow for 2 seconds, and the cycle repeats every 12 seconds.",
      "Only one LED is ever lit at a time.",
      "There is no live chart in this project: nothing is measured. Time the cycle with your phone's stopwatch to check the delays.",
    ],
    tryNext: [
      "Change the timings to red 10 s, green 8 s and yellow 3 s, and work out the new cycle time before you run it.",
      "Make yellow flash three times instead of staying on: replace its single 2 second step with LED On, Sleep 0.3, LED Off, Sleep 0.3, three times over.",
      "Add a fourth LED as a pedestrian walk light that is on only while red is on: switch it on and off next to the red LED blocks.",
    ],
    hints: [
      "Each colour needs three steps. What are they?",
      "Which block makes the board wait, and how long should each colour last?",
      "Inside the Forever Loop: LED On (red pin), Sleep 5, LED Off (red pin). Then the same for green with 5 and for yellow with 2.",
      "Nine blocks in a single chain: red on, sleep 5, red off, green on, sleep 5, green off, yellow on, sleep 2, yellow off, each LED block set to its pin from the table.",
    ],
    lesson: "b3-sequence-and-delay",
    minutes: 20,
  },

  demo_rfid_door_lock: {
    goal: "Build an RFID door lock: the allowed card turns a servo to open the latch for 3 seconds, and any other card sounds a buzzer.",
    concepts: ["RFID card ID", "text comparison", "nested if / else", "pin planning"],
    parts: [
      "RC522 (MFRC522) RFID reader with a card and a key tag",
      "SG90 servo",
      "active buzzer module (three pins) or a small active buzzer under about 20 mA",
      "4 x AA battery pack for the servo",
      "level shifter, or 1 kΩ and 2 kΩ resistors for four lines (Arduino Uno only)",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} Build in stages, reader first. The RC522 is a 3.3 V part: power it from the 3.3 V pin on both boards, never from 5 V. On an ESP32 its signal lines connect directly. ` +
      "On an Arduino Uno the four lines going into the reader (clock, data in, select and reset) carry 5 V, which is outside the chip's rating: use a level shifter, or a 1 kΩ and 2 kΩ divider on each of those four lines. The data line back to the Uno needs nothing. The reader pin labelled SDA is the SPI select line, not I2C. " +
      "Servo: signal to the servo pin in the table, power from its own 5 V to 6 V supply with the supply's negative joined to the board's GND, never from a GPIO pin. " +
      `${BUZZER_RULE} On an ESP32, install the mfrc522 library from the Libraries panel before you run. ` +
      "A card's ID is not a secret and can be copied, so this lock teaches identification only and must never guard anything valuable.",
    blockNotes: {
      lock_1:
        "Runs once, before the loop, and makes the buzzer's pin an output. The Pin Write blocks in the wrong card branch can only switch a pin that has been set up this way first.",
      lock_2:
        "Runs once at start-up and sends the servo to 0°, so the lock always begins closed, even after a power cut while it was open. Note the servo port on the block: it differs between boards, because on the Arduino Uno the reader's SPI and reset lines take the pin of the first servo port.",
      lock_3:
        "Asks the reader for a card five times a second. That is far quicker than anyone taps a card, so a tap is never missed, and slow enough to keep the serial terminal readable.",
      lock_4:
        "Asks the reader whether a card is present and stores its ID as text in card_uid, typically eight characters made of 0 to 9 and A to F. With no card the text is empty.",
      lock_5:
        "Checks that card_uid is not empty, so nothing else happens when no card is there. The value box of an If/Else takes only numbers, so the text comparison sits in brackets in the left box and is tested against 1: the brackets give 1 when true and 0 when false.",
      lock_6:
        "Prints the card's ID in the serial terminal on every tap. This is how you find your own card's ID to put in the next block.",
      lock_7:
        "Compares card_uid with the allowed ID, A1B2C3D4 in the example, which is not your card. Replace only those eight characters with your card's ID exactly as printed, in capitals and without spaces, keeping the quotation marks and the brackets.",
      lock_8:
        "Allowed card: turns the latch servo on the port shown on the block to 90°, unlocked. Check the angle against your latch, because how far it must turn depends on how the arm is fixed.",
      lock_9:
        "Keeps the lock open for 3 seconds. During this wait the program does not read the reader, so a second card tapped now is ignored.",
      lock_10:
        "Returns the servo to 0°, locking again. Because this block always follows the pause, this branch can never leave the door unlocked.",
      lock_11:
        "Wrong card: sets the buzzer pin HIGH, so the buzzer sounds. If your module sounds on LOW, swap the values in the two Pin Write blocks.",
      lock_12:
        "Holds the beep for one second, long enough to notice. The program reads no cards during this second, just as during the open pause.",
      lock_13:
        "Sets the buzzer pin LOW again. Without this block the beep would never stop.",
    },
    observe: [
      "The servo moves to the locked position as soon as the program starts.",
      "Each tap prints the card's ID in the serial terminal. With the example ID still in the block, every card gives a one second beep.",
      "After you put your own ID in the inner If/Else, your card opens the lock for 3 seconds and any other card beeps.",
    ],
    tryNext: [
      "Put your own card's ID into the inner If/Else and test both branches: your card opens, another card beeps.",
      "Add a green LED that is on while the lock is open and a red LED that lights with the buzzer. Put both on output pins that are not in the wiring table: on the Arduino Uno the reader uses the pin of the board's own LED.",
      "Allow a second card: in the false branch of the inner If/Else, add another If/Else that checks a second ID before the buzzer sounds.",
    ],
    hints: [
      "Which block reads the card, and what is in its variable when no card is there?",
      "The If/Else value box takes only numbers, but an ID is text. How can a comparison in the left box turn into 1 or 0?",
      "Outer If/Else: (card_uid != \"\") == 1, with a Print of card_uid inside. Inner If/Else: (card_uid == \"your ID\") == 1.",
      "Inner true branch: Servo 90, Sleep 3, Servo 0. Inner false branch: Pin Write 1, Sleep 1, Pin Write 0. Before the loop: GPIO Pin (OUT) for the buzzer and Servo 0.",
    ],
    lesson: "b9-rfid-door-lock",
    minutes: 50,
  },

  demo_fan_control: {
    goal: "Build a fan controller that switches a fan on through a relay when the room is hotter than 30 °C and off when it cools down.",
    concepts: ["temperature threshold", "relay switching", "power budget", "hysteresis"],
    parts: [
      "DHT11 temperature and humidity module",
      "5 V relay module (single channel)",
      "small 5 V DC fan",
      "separate 5 V DC adapter or battery pack for the fan",
      "diode such as a 1N4007 (flyback diode across the fan)",
      "breadboard and jumper wires",
    ],
    wiring:
      `${UNPLUG} DHT11 module: VCC to 3.3 V on an ESP32 or 5 V on an Arduino Uno, GND to GND, data to the pin in the table. ${RELAY_POWER} ` +
      "Test first without the fan: warm the sensor between your fingers and listen for the relay. Then, with USB unplugged, wire the fan's own supply through COM and NO, with the diode across the fan's leads, striped end to positive. " +
      "Why a separate supply: board 50 mA + DHT11 2 mA + relay 75 mA + fan 200 mA = 327 mA, and with the usual one and a half times margin that is about 490 mA, right at the edge of a 500 mA USB port. " +
      NO_MAINS,
    blockNotes: {
      fan_1:
        "Two seconds per pass. Room temperature changes slowly, and a DHT11 cannot be read faster than about once a second.",
      fan_2:
        "Reads temperature in degrees Celsius and humidity in percent, and sends both to the live charts. Only temperature is used in the decision.",
      fan_3:
        "Asks whether temperature is above 30. The threshold is in real degrees, so it is the same on both boards. A DHT11 is accurate to about 2 °C, so two sensors side by side may disagree about whether the room is above 30.",
      fan_4:
        "Hot: switches the relay on, which joins COM to NO and runs the fan from its own supply. If the fan runs when cool and stops when hot, set the block's Active low option to Yes.",
      fan_5:
        "Cool enough: switches the relay off and the fan stops. Without this branch the fan would run forever after the first hot reading.",
    },
    observe: [
      "Two live charts show temperature and humidity every two seconds.",
      "Lower the 30 to just above your room's reading, then warm the sensor between your fingers: the relay clicks on, and clicks off again a little after you let go.",
      "When the room sits right at the threshold, the relay clicks on and off every couple of seconds as the reading steps back and forth.",
    ],
    tryNext: [
      "Find your room's temperature on the chart and set the threshold 2 degrees above it, so you can test with your fingers.",
      `Add hysteresis like a real controller: switch on above 30 and ${HYSTERESIS_HOW}, for example switching off only below 28.`,
      "Show the temperature and the fan's state on a 16x2 LCD, with an LCD block in each branch reading 'Fan ON' or 'Fan OFF'.",
    ],
    hints: [
      "Which block measures the room temperature?",
      "Which block can switch a fan that needs more current than a pin can give?",
      "DHT11 block in the loop body, then an If/Else testing temperature > 30.",
      "True branch: a Relay block set to On. False branch: a Relay block set to Off. Loop delay 2000 ms.",
    ],
    lesson: "b7-powering-a-project",
    minutes: 35,
  },

  // ── Kokoon robot board ────────────────────────────────────────────────────

  builtin_rc_car: {
    goal: "Build a two-wheel robot car on the Kokoon board that drives forward while one button is held, reverses while the other is held, and stops when you let go.",
    concepts: ["DC motor speed and direction", "motor ports", "push button input", "nested if / else"],
    parts: [
      "Kokoon board (ESP32-S3) with its onboard motor driver",
      "two DC gear motors with wheels",
      "the robot's battery pack for the motors",
      "two push buttons and jumper wires",
    ],
    wiring:
      "Switch the power off and unplug USB before wiring. Plug the left wheel motor into motor port L1 and the right wheel motor into R1; the onboard driver supplies the motor current, so no motor ever connects to a GPIO pin. " +
      "Each push button goes between its signal pin and GND, on the sensor port and pin shown on its Push Button block. The block turns on the board's internal pull-up, so no resistor is needed. " +
      "Lift the car so its wheels are off the table for the first test: the motors stay still until a button is pressed, but a wrong wire should not send the car off the desk.",
    blockNotes: {
      car_n1:
        "Everything joined to the body repeats forever. This loop has no delay of its own: the Sleep block at the end of the chain sets the pace instead.",
      car_n2:
        "Reads the forward button into fwd_btn: 1 while pressed, 0 when released. Reading both buttons first, before any decision, means every pass works from a fresh pair of values.",
      car_n3:
        "Reads the backward button into bwd_btn in the same way. It sits on the second pin of the same sensor port, so the Port stays the same and only the Data Pin changes.",
      car_n7:
        "The first decision: is fwd_btn equal to 1? If yes, the true branch drives forward. If no, the false branch goes on to ask about the backward button. Forward is asked first, so it wins when both buttons are held.",
      car_n4:
        "Forward pressed: drives the left wheel (Motor Port L1) Forward at 70 % through the board's onboard motor driver. A new block starts at 50 %, so set the speed as well as the direction.",
      car_n5:
        "Drives the right wheel Forward at 70 %. Set its Motor Port to R1: a new block starts on L1, and two blocks on one port turn only one wheel.",
      car_n8:
        "Runs only when forward is not pressed, and asks the second question: is bwd_btn equal to 1? An If/Else inside the false branch of another gives three outcomes: forward, backward or stop.",
      car_n9:
        "Backward pressed: the left wheel (Motor Port L1) in Reverse at 70 %. It is the forward block with only the direction changed.",
      car_n10:
        "The right wheel in Reverse at 70 %, so both wheels pull the car straight back. Set its Motor Port to R1.",
      car_n11:
        "Neither button pressed: Brake stops the left wheel (Motor Port L1). Without this branch the motors would keep the last command and the car would never stop.",
      car_n12:
        "Brake on the right wheel: set its Motor Port to R1. Every path through the two decisions ends by commanding both wheels, so no wheel is ever left running by mistake.",
      car_n6:
        "Waits 50 ms before the loop runs again, so the buttons are checked about 20 times a second. That feels instant to a driver and stops the motors being rewritten thousands of times a second.",
    },
    observe: [
      "Nothing moves when the program starts: with no button pressed, both wheels are on Brake.",
      "Hold the forward button and both wheels turn forward at 70 %; let go and they stop within a twentieth of a second. The backward button does the same in reverse.",
      "Hold both buttons and the car drives forward, because the forward question is asked first.",
      "If one wheel turns the wrong way, the motors are mounted as mirror images: swap that motor's plug round, or swap Forward and Reverse on that wheel's blocks.",
    ],
    tryNext: [
      "Make reversing gentler: lower the speed on the two Reverse blocks to 50 %.",
      "Spin on the spot when both buttons are held: in the true branch of the first If/Else, add an If/Else on bwd_btn == 1 with L1 Forward and R1 Reverse in its true branch, and move the two Forward blocks into its false branch.",
      "Add a turbo button like the Tank project: a Variable block sets speed to 60 or 100, and each motor block's speed is bound to the variable speed instead of the fixed 70.",
    ],
    hints: [
      "The car has three states: forward, backward and stopped. How many yes or no questions does it take to choose between three things?",
      "Read both buttons first, then decide. Which block makes a decision, and where can a second one go?",
      "After the two Push Button blocks: an If/Else on fwd_btn == 1. True branch: two DC Motor blocks set Forward at 70 %, one on Motor Port L1 and one on R1.",
      "False branch: a second If/Else on bwd_btn == 1, with two Reverse blocks on true and two Brake blocks on false. The Sleep block hangs off the bottom of the first If/Else.",
    ],
    minutes: 35,
  },

  builtin_tank: {
    goal: "Build a tracked robot on the Kokoon board that pivots left or right, drives straight with both buttons held, stops when you let go, and goes faster while a turbo button is held.",
    concepts: ["differential steering", "multi motor control", "variables", "nested if / else"],
    parts: [
      "Kokoon board (ESP32-S3) with its onboard motor driver",
      "tank chassis with left and right tread motors",
      "the robot's battery pack for the motors",
      "three push buttons and jumper wires",
    ],
    wiring:
      "Switch the power off and unplug USB before wiring. Plug the left tread motor(s) into the left motor ports (L1, L2) and the right tread motor(s) into the right ports (R1, R2); the onboard driver supplies the motor current. " +
      "Each push button goes between its signal pin and GND, on the sensor port and pin shown on its Push Button block, using the board's internal pull-up, so no resistor is needed. " +
      "Lift the tank so the treads are clear of the table for the first test.",
    blockNotes: {
      tank_n1:
        "Everything joined to the body repeats forever. The Sleep block at the end of the chain sets how often it runs.",
      tank_n2:
        "Reads the left button into left_btn: 1 while pressed, 0 when released.",
      tank_n3:
        "Reads the right button into right_btn. It uses the second pin of the same sensor port as the left button.",
      tank_n4:
        "Reads the turbo button into turbo_btn. Two sensor ports give four signal pins, and this button takes the first pin of the second port.",
      tank_n7:
        "Chooses the speed for this pass before any motor is touched: is turbo_btn equal to 1? Deciding the speed once, in one place, keeps the four motor blocks further down simple.",
      tank_n8:
        "Turbo held: stores 100 in the variable speed, which the motor blocks read as 100 %.",
      tank_n9:
        "Turbo not held: stores 60 in speed. One of these two Variable blocks runs on every pass, so speed always has a value before a motor block uses it.",
      tank_n10:
        "The steering decision starts here: is left_btn pressed? Each branch then asks about right_btn, which gives four cases from two buttons: both, left only, right only, none.",
      tank_n11:
        "Left is pressed. Is right_btn pressed as well? Yes means both buttons, so drive straight; no means left alone, so pivot left.",
      tank_n12:
        "Both buttons: left side and right side Forward, so the tank drives straight ahead. Switch the block's View to L/R, which sets the two left ports and the two right ports as pairs, and type speed into the variable box of each side so both follow the variable speed.",
      tank_n5:
        "Left only: View on L/R again, left side Reverse and right side Forward, both bound to the variable speed. Running the two sides against each other pivots the tank to the left on the spot, which is how a tank steers without a steering wheel.",
      tank_n13:
        "Left is not pressed. Is right_btn pressed? Yes means pivot right; no means nothing is pressed, so stop.",
      tank_n14:
        "Right only: View on L/R, left side Forward and right side Reverse, both bound to the variable speed. It is the mirror image of the left pivot.",
      tank_n15:
        "No button: switch Sync all to Sync, which applies one setting to all four motor ports, and set it to Brake. Without this branch the treads would keep their last command after you let go.",
      tank_n6:
        "Waits 50 ms before the next pass, so the buttons are checked about 20 times a second. That feels instant, and the motors are not rewritten thousands of times a second.",
    },
    observe: [
      "Nothing moves when the program starts: with no button pressed, every motor is on Brake.",
      "Hold left and the tank pivots left on the spot; hold right and it pivots right; hold both and it drives straight ahead. Let go and it stops.",
      "Hold turbo together with any of those and the treads run at 100 % instead of 60 %. Turbo alone does nothing, because no direction is chosen.",
      "If one tread runs the wrong way, swap that motor's plug round, or swap Forward and Reverse for that side on the three driving blocks.",
    ],
    tryNext: [
      "Tune the two speeds: try 40 for careful driving and 80 for turbo, and see how sharply the tank pivots at each.",
      "Make a gentler swing turn: in the two pivot blocks set the inner side to Brake instead of Reverse, so the tank turns round one tread.",
      "Add a fourth button on the free sensor port pin for reverse: an If/Else on it, before the steering decision, that runs both sides in Reverse.",
    ],
    hints: [
      "How does a tank turn without a steering wheel? And how many different cases can two buttons give?",
      "Choose the speed first and store it in a variable. Then decide the direction with an If/Else inside each branch of another If/Else.",
      "After the three Push Button blocks: an If/Else on turbo_btn == 1 with Variable speed = 100 on true and speed = 60 on false. Below it, an If/Else on left_btn == 1 with an If/Else on right_btn == 1 in each branch.",
      "Four Multi Motor blocks. Both: View on L/R, both sides Forward. Left only: left Reverse, right Forward. Right only: the opposite. None: Sync all on Sync, Brake. Bind the speed of each side to the variable speed.",
    ],
    minutes: 45,
  },

  builtin_forklift: {
    goal: "Build a Bluetooth forklift on the Kokoon board that you drive from a phone with single letter commands for driving, turning, speed, lights, the screen and the fork.",
    concepts: ["Bluetooth Low Energy commands", "command map branches", "timed motor bursts", "a variable shared between commands"],
    parts: [
      "Kokoon board (ESP32-S3) with its onboard motor driver, OLED screen and 8 LED NeoPixel ring",
      "four DC gear motors with wheels",
      "servo (such as an SG90 or MG90S) on a servo port, linked to the fork",
      "the robot's battery pack for the motors",
      "a phone with a BLE UART app that can send text, such as nRF Connect",
    ],
    wiring:
      "Switch the power off and unplug USB before wiring. Plug the left motors into L1 and L2 and the right motors into R1 and R2, and the fork servo into the servo port shown on the Servo blocks. " +
      "Motors and servo take their current from the board's driver and battery, never from a GPIO pin. Keep fingers clear of the fork and wheels when a command arrives. " +
      "On the phone, scan for the device named Forklift, connect to its UART service and send one letter at a time: F, B, R, L, +, -, N, O, U or D.",
    blockNotes: {
      fk_n0:
        "Runs once, before the loop: stores 80 in the variable speed. Every drive block reads speed, so it must exist before the first command arrives; without this block, sending F before + or - would stop the program with an error.",
      fk_n1:
        "Repeats forever, so the board keeps checking for new Bluetooth commands. Each pass handles at most the one command that has just arrived.",
      fk_n2:
        "Makes the board a Bluetooth Low Energy device called Forklift and stores each piece of text the phone sends in cmd. Its command map gives every letter its own output, so F runs the chain on the first output, B the second, and so on. The serial terminal shows a line when a phone connects or disconnects.",
      fk_n3:
        "F: runs all four motors Forward together. With Sync all switched to Sync, one speed and direction applies to every motor port, and the speed is bound to the variable speed (type speed into the block's variable box), so the wheels turn at whatever + or - last chose (80 % at the start).",
      fk_n4:
        "Lets the forklift roll forward for 0.75 s. While it waits the board reads no new commands, so a letter sent now is handled afterwards.",
      fk_n5:
        "Brakes all four motors (Sync all on Sync, direction Brake). Ending every drive command with a brake makes each F a short, controlled burst, so the forklift cannot run away if the phone disconnects.",
      fk_n6:
        "B: runs all four motors in Reverse, again with Sync all on Sync and the speed bound to the variable speed. It is the F chain with only the direction changed.",
      fk_n7:
        "Reverses for 0.75 s, the same length as a forward burst. As with F, the board reads no new commands during this wait.",
      fk_n8:
        "Brakes all four motors at the end of the backward burst. Without it the forklift would keep reversing until the next command arrived.",
      fk_n9:
        "R: left side Forward and right side Reverse, which spins the forklift to the right on the spot. The block's View is on L/R, which sets the two left ports and the two right ports separately; both sides are bound to the variable speed.",
      fk_n10:
        "Turns for 0.5 s. A shorter burst than driving keeps each turn small and easy to aim.",
      fk_n9b:
        "Brakes every motor after the right turn, so the forklift stops facing its new direction. Each turn is a fixed, repeatable step: send R again to turn further.",
      fk_n11:
        "L: View on L/R, left side Reverse and right side Forward at the variable speed, the mirror image of R. This spins the forklift to the left on the spot.",
      fk_n12:
        "Turns left for 0.5 s. Keep it the same as the right turn so that left and right steps match.",
      fk_n12b:
        "Brakes every motor after the left turn. Like every other drive chain, this command ends with the robot standing still.",
      fk_n13:
        "+: stores 100 in speed. Nothing moves yet: the new value is used by the next F, B, R or L, because those motor blocks read speed each time they run.",
      fk_n14:
        "-: stores 40 in speed, the slow setting for careful lifting. It stays in force until + is sent or the board restarts, when speed goes back to 80.",
      fk_n15:
        "N: lights all 8 LEDs of the onboard NeoPixel ring cyan at 80 % brightness, a working light for the forklift. The ring stays lit until another command changes it.",
      fk_n16:
        "O: writes 'Forklift OK' and 'BT Ready' on the onboard OLED screen. It is a quick check that commands are reaching the board even when the robot is not moving.",
      fk_n17:
        "U: turns the fork servo to 0°, raised in this build. Which angle means up depends on how the fork is linked, so swap U and D angles if it moves the wrong way.",
      fk_n18:
        "D: turns the fork servo to 90°, lowered. Start with small angle changes so the servo never drives the fork against its end stop.",
    },
    observe: [
      "The serial terminal prints a line when your phone connects and another when it disconnects.",
      "Sending F or B gives a 0.75 s burst forward or backward and then a stop; R and L give a 0.5 s turn.",
      "Send - and then F: the burst is clearly slower and shorter in distance (40 %). Send + and then F: it is the fastest (100 %). Before either, bursts run at 80 %.",
      "N lights the NeoPixel ring cyan, O shows the status text on the OLED, and U and D move the fork.",
    ],
    tryNext: [
      "Add an S command to the command map that brakes all motors immediately, wired to a Multi Motor block set to Brake.",
      "Give + and - more than two settings: change their values to min(100, speed + 20) and max(40, speed - 20), so each press steps the speed up or down and it never leaves 40 to 100.",
      "Change the N command to switch the ring off with a second letter, or to a different colour for reversing.",
    ],
    hints: [
      "Which block receives text from the phone, and how does it decide which chain to run?",
      "A drive command needs three steps so the forklift stops on its own. What are they? And where must speed get its first value?",
      "A Variable block speed = 80 above the Forever Loop. From the BLE block's F output: Multi Motor (Sync, Forward, speed bound to the variable speed), Sleep 0.75, Multi Motor (Sync, Brake).",
      "Turns use the L/R view: R is left Forward and right Reverse, Sleep 0.5, then Brake. + and - each go to a Variable block (speed = 100, speed = 40). U and D each go to one Servo block at 0 and 90.",
    ],
    minutes: 60,
  },

  builtin_turret: {
    goal: "Build a two-axis pan and tilt turret on the Kokoon board that you aim with four buttons: each button moves its servo a small step for as long as it is held.",
    concepts: ["servo angle", "servo ports", "variables that remember", "keeping a value inside limits"],
    parts: [
      "Kokoon board (ESP32-S3) with its servo ports",
      "two servos (such as SG90) on a pan and tilt bracket",
      "four push buttons and jumper wires",
    ],
    wiring:
      "Switch the power off and unplug USB before wiring. Plug the pan servo into servo port S1 and the tilt servo into S2, brown or black wire towards GND. A servo plug fits either way round, and reversed power can destroy the servo. " +
      "Each push button goes between its signal pin and GND, on the sensor port and pin shown on its Push Button block, using the board's internal pull-up. The four buttons use both pins of both sensor ports. " +
      "Do not force the bracket round by hand, which strips the servo gears, and keep fingers clear when the program starts: both servos move to 90° straight away.",
    blockNotes: {
      tur_n9:
        "Runs once, before the loop: stores 90 in pan, the centre of the servo's half turn. The variable remembers the pan angle from one pass to the next, which is what lets a button nudge it step by step.",
      tur_n10:
        "Runs once: stores 90 in tilt. Both variables must be set above the Forever Loop, because the loop changes them by adding to or taking from their old value.",
      tur_n1:
        "Everything joined to the body repeats forever. The Sleep block at the end of the chain sets the pace, so the loop itself has no delay.",
      tur_n2:
        "Reads the pan left button into pan_left: 1 while pressed, 0 when released.",
      tur_n3:
        "Reads the pan right button into pan_right, on the second pin of the same sensor port.",
      tur_n5:
        "Reads the tilt up button into tilt_up, on the first pin of the second sensor port.",
      tur_n6:
        "Reads the tilt down button into tilt_down, on the last free sensor port pin. All four buttons are read before any decision is made.",
      tur_n11:
        "Is pan_left pressed? Only the true branch is used: when the button is up, nothing changes and the program moves on.",
      tur_n12:
        "Takes 5 off pan. Writing it as max(0, pan - 5) keeps the larger of 0 and the new angle, so pan can never go below 0.",
      tur_n13:
        "Is pan_right pressed? It is a separate question, not the false branch of the first, so holding both buttons takes 5 off and puts 5 back: the turret stays where it is.",
      tur_n14:
        "Adds 5 to pan. min(180, pan + 5) keeps the smaller of 180 and the new angle, so pan stops at 180, the end of the servo's travel.",
      tur_n4:
        "Sends the pan servo on port S1 to the angle held in pan. The angle box holds the variable's name instead of a number, so the servo follows the variable.",
      tur_n15:
        "Is tilt_up pressed? The tilt axis repeats the pan pattern with its own variable.",
      tur_n16:
        "Adds 5 to tilt, stopping at 180.",
      tur_n17:
        "Is tilt_down pressed?",
      tur_n18:
        "Takes 5 off tilt, stopping at 0.",
      tur_n7:
        "Sends the tilt servo on port S2 to the angle held in tilt. It must be a different port from the pan servo: two blocks on one port fight over the same servo.",
      tur_n8:
        "Waits 50 ms before the next pass. A held button therefore moves its servo 5° twenty times a second, about 100° per second, so a full sweep takes just under two seconds.",
    },
    observe: [
      "When the program starts, both servos move to 90° and hold there.",
      "Hold pan right and the turret sweeps smoothly one way; let go and it stays exactly where it stopped. Pan left sweeps back. The tilt buttons do the same on the other servo.",
      "Keep a button held and the servo stops at the end of its range (0° or 180°) instead of straining past it.",
      "If left and right, or up and down, are the wrong way round for your bracket, swap the two buttons' wires or swap the + and - in that pair of Variable blocks.",
    ],
    tryNext: [
      "Change the feel: a step of 2 instead of 5 gives slow, fine aiming; a step of 10 is fast but jumpy.",
      "Protect the bracket: if the tilt arm hits the frame before 0 or 180, narrow its limits, for example max(30, tilt - 5) and min(150, tilt + 5).",
      "Add a recentre: put an If/Else on pan_left == 1 just before the Sleep, with a second If/Else on pan_right == 1 in its true branch that sets pan and tilt back to 90 when both pan buttons are held.",
    ],
    hints: [
      "A servo block needs an angle. If a button should nudge the angle a little each time, where does the program keep the angle between passes?",
      "Two Variable blocks above the loop (pan = 90, tilt = 90). Inside the loop, each button gets its own If/Else that changes one variable.",
      "After the four Push Button blocks: If pan_left == 1, a Variable block pan = max(0, pan - 5) on true. Then If pan_right == 1 with pan = min(180, pan + 5). Then a Servo block on S1 with pan typed in its angle box.",
      "Repeat for tilt_up and tilt_down with the variable tilt and a Servo block on S2, then a Sleep of 0.05 s. Each If/Else, Servo and Sleep hangs off the bottom output of the block before it.",
    ],
    minutes: 45,
  },
};

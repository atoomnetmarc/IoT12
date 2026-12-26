# Assembly instructions

Use the [interactive BOM](bom/ibom.html) to find the value and position of each component.

1. Read the special instructions for R60, R61, R62 and R63 in the schematic.
2. Solder all small 0805 SMD resistors and capacitors.
3. Measure all resistors and check that each has the correct resistance.
4. Solder the other SMD components.
5. Clean the PCB.
6. Inspect the PCB with a microscope. Look for short circuits between the pins of the ICs and remove them.
7. Solder all through-hole components.
8. Clean the PCB.

The result looks like this:

![](IoT12%20Control%20Board-no%20modules.jpg)

Test the PCB with a current-limited power supply:

1. Apply 5V to +5V and GND on J4. Almost no current flows.
2. Apply 3.3V to 3V3 and GND on J6. Almost no current flows.

# Pinout J1, Board-to-board Display

Connects to the Display Adapter. The direction is seen from the control board.

| Pin# | Description | Direction |
| ---- | ----------- | --------- |
| 1    | +3.3V       | Power     |
| 2    | TFT_DC      | Out       |
| 3    | GND         | Power     |
| 4    | TFT_SCLK    | Out       |
| 5    | GND         | Power     |
| 6    | TFT_MOSI    | Out       |
| 7    | GND         | Power     |
| 8    | TFT_MISO    | In        |
| 9    | GND         | Power     |
| 10   | TFT_CS      | Out       |
| 11   | TFT_LED     | Out       |
| 12   | TFT_RST     | Out       |
| 13   | TOUCH_CS    | Out       |
| 14   | TOUCH_IRQ   | In        |

# Pinout J2, Speaker

Connects to the speaker, for spoken soldering instructions for people with a visual impairment.

| Pin # | Description |
| ----- | ----------- |
| 1     | Loudspeaker |
| 2     | Loudspeaker |

# Pinout J4, Board-to-board Power

Connects to the power supply board.

| Pin # | Description        |
| ----- | ------------------ |
| 1     | 24V switched power |
| 2     | 5V always on       |
| 3     | GND                |
| 4     | 24V_ON             |

# Pinout J5, T12 soldering iron

| Pin # | Description                      |
| ----- | -------------------------------- |
| 1     | SHAKE_IN                         |
| 2     | NTC_IN                           |
| 3     | ESD, connected with 100KΩ to GND |
| 4     | IRON\_-                          |
| 5     | IRON\_+                          |

# Pinout J6, Expansion I/O

Expansion connector, wired to the SAMD21 (EXP_D5, EXP_D7, EXP_SCL, EXP_SDA). The firmware does not use it.

| Pin # | Description |
| ----- | ----------- |
| 1     | EXP_D5      |
| 2     | EXP_D7      |
| 3     | EXP_SCL     |
| 4     | EXP_SDA     |
| 5     | +3.3V       |
| 6     | GND         |

# Pinout A1, ESP32

The main processor, with WiFi.

| GPIO # | Description | Direction |
| ------ | ----------- | --------- |
| EN     | ESP32_RESET | In        |
| IO32   | TFT_LED     | Out       |
| IO33   | I2S_SD      | Out       |
| IO25   | I2S_BCK     | Out       |
| IO26   | I2S_WS      | Out       |
| IO21   | ESP32_SDA   | Bidir     |
| IO22   | ESP32_SCL   | Out       |
| IO14   | I2S_GAIN1   | Out       |
| IO13   | I2S_GAIN0   | Out       |
| IO15   | TFT_CS      | Out       |
| IO2    | TFT_DC      | Out       |
| IO4    | TFT_RST     | Out       |
| IO5    | TOUCH_CS    | Out       |
| IO18   | TFT_SCLK    | Out       |
| IO19   | TFT_MISO    | In        |
| IO23   | TFT_MOSI    | Out       |
| IO27   | I2S_DATA    | Out       |
| IO34   | TOUCH_IRQ   | In        |
| IO35   | HEAT_INT    | In        |

# Pinout A3, SAMD21

The heat controller.

| GPIO #    | Description  | Direction |
| --------- | ------------ | --------- |
| RESET     | SAMD21_RESET | In        |
| PA02      | NTC          | In        |
| PB08      | TEMP         | In        |
| PB09+PA04 | SHAKE        | In        |
| PA05      | VIN          | In        |
| PB02      | IRON_CURRENT | In        |
| PA14      | HEAT_INT     | Out       |
| PA15      | EXP_D5       | Bidir     |
| PA20      | FLASH_CS     | Out       |
| PA21      | EXP_D7       | Bidir     |
| PA06      | ADC_RDY      | In        |
| PA07      | 24V_ON       | Out       |
| PA18      | HEAT_PWM     | Out       |
| PA22      | HEAT_SDA     | Bidir     |
| PA23      | HEAT_SCL     | Out       |
| PA08      | ESP32_SDA    | Bidir     |
| PA09      | ESP32_SCL    | In        |
| PA16      | EXP_SDA      | Bidir     |
| PA17      | EXP_SCL      | Out       |
| PA12      | MISO         | In        |
| PB11      | SCK          | Out       |
| PB10      | MOSI         | Out       |

# Pinout U2, ADS1115

16-bit ADC with I2C address 0x48, on the HEAT I2C bus.

| Pin # | Pin name  | Description  | Direction |
| ----- | --------- | ------------ | --------- |
| 1     | ADDR      | GND          | In        |
| 2     | ALERT/RDY | ADC_RDY      | Out       |
| 3     | GND       | NEAR_ADC_GND | In        |
| 4     | AIN0      | TEMP         | In        |
| 5     | AIN1      | NTC          | In        |
| 6     | AIN2      | IRON_CURRENT | In        |
| 7     | AIN3      | VIN          | In        |
| 8     | VDD       | +3.3V        | In        |
| 9     | SDA       | HEAT_SDA     | Bidir     |
| 10    | SCL       | HEAT_SCL     | In        |

# Changelog

**Control board PCB version V2.2**

- Removed debug LED
- Removed 5110 LCD
- Removed rotary encoder
- Added header for 2.8" ILI9341 320x240 touch TFT
- Added relay for switching 24V
- Moved power supply circuitry to power supply PCB
- Removed small EEPROM
- Added SPI flash
- Added expansion header
- Changed the PCB layout to fit on the bottom lid of the enclosure

**Control board PCB version V2.1**

- Swapped SDA/SCL I2C minion pins on heater controller.
- Swapped SDA/SCL I2C master pins on heater controller.
- Renamed PWM_HEAT to HEAT_PWM.
- Re-added MAX809S voltage monitor to keep ESP32 in reset if 3.3V is too low.
- Set the rating of F1 to 50% of the maximum current of the T12 tip. See the notes in the schematic.
- Moved the Vin measurement of the ADC to the output side of F1.
- Moved USB connector and reset button of heater controller.

**Control board PCB version V2.0**

- Moved the safety features to the microcontroller.
- Moved the heating control to the microcontroller.
- Changed shape and layout of pcb.

**Control board PCB version V1.1**

- Added an explanation to the schematic about matched resistors for the instrumentation amplifiers.
- Changed the gain resistors of the instrumentation amplifiers to keep Vout under 1V at full scale input.
- Added series diode to output of voltage monitor.
- Lowered value of C2-C5 from 10nF to 1nF.
- Added D9 and D10.
- Changed value of R9 from 100R to 1k
- Added a circuit that switches off the heating when the tip overheats.

**Control board PCB version V1.0**

- First version that was made as a PCB.

# Errata

**Control board PCB version V2.2**

No known errors.

**Control board PCB version V2.1**

- The contacts of the 5110 LCD module seem to become unreliable after some use. The fix is a different display, which needs a new PCB design.
- The temperature was wrong and unstable on one occasion. Arcs in the power switch at power-on are a possible cause. The fix is a different power switch, and firmware that detects this situation and switches off the heating.

**Control board PCB version V2.0**

- I2C between the ESP32 and the heat controller does not work, because SDA and SCL are swapped. To fix this, swap them on the PCB near R55 and R56.
- I2C between the heat controller and the EEPROM and ADC does not work, because SDA and SCL are swapped here too :unamused:. To fix this, swap them between R53, R54 and the heat controller. Do this on the bottom, where the SDA and SCL traces run next to each other.
- The ESP32 locks up if the supply voltage rises too slowly.

**Control board PCB version V1.1**

- The overheating protection circuit is not very stable. There is no fix.

**Control board PCB version V1.0**

- The silkscreen in the 'Solder iron connector' block is wrong. '5, red, +.' and '4, black, ground.' are swapped, so positive temperatures give negative voltages. To fix this, swap the wires. V1.1 has the correct silkscreen.
- The gain of the instrumentation amplifiers is not correct.
- Programming over USB is not possible.
- A temperature measurement takes too long (20ms).

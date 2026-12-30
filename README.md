![](3d/case.png)

# Hi!

IoT12 is a soldering iron controller for T12 tips. It works with a soldering iron handle that has a GX12-5 connector (KSGER FX9501 handle). The pinout of the GX12-5 connector must match [this table](#control-board-j5-to-gx12-5-connector).

The name IoT12 combines IoT (the controller connects to the internet over WiFi) and T12 (the type of soldering iron tip).

The project has these parts:

- [3D models for the case](3d/)
- [Firmware for the heat controller and main processor](firmware/)
- [Schematics and PCBs](hardware/)
- [Browser demo](demo/): the main processor firmware on a virtual workbench

# Status

**Experimental and incomplete. Do not replicate yet.**

**Never leave the device unattended while it is switched on. Something can go wrong.**

# Assembly

You need:

- all 3D printed parts from the [3d](3d/README.md) directory
- the 3 PCBs from the [hardware](hardware/README.md) directory

# Cable harness

Make four cables with JST-XH connectors and one ribbon cable with IDC connectors. Use wire that can carry 3A for the JST-XH cables. I used 0.2mm² wire (24 AWG, RS PRO series, stranded tinned copper with PVC insulation).

## Power supply J2 to power switch

1. Cut 2 wires of 14cm (5 33/64 inch).
2. Crimp a JST-XH pin on one end of each wire.
3. Push the pins into a JST-XHP-2 connector.
4. Solder the other ends to a 16mm round rocker switch.

| Pin   | Description       | Wire color    |
| --:   | --                | --            |
| 1     | To power switch   | Purple        |
| 2     | To power switch   | Purple        |

![](switch%20cable.jpg)

## Power supply J3 to Control Board J4

1. Cut 4 wires of 14cm.
2. Crimp a JST-XH pin on both ends of each wire.
3. Push the pins into a JST-XHP-4 connector on each side.

| Pin   | Description   | Wire color    |
| --:   | --            | --            |
| 1     | +24V          | Yellow        |
| 2     | +5V           | Red           |
| 3     | GND           | Black         |
| 4     | +24V ON       | Pink          |

![](power%20supply%20cable.jpg)

## Control board J2 to speaker

1. Cut 2 wires of 14cm.
2. Crimp a JST-XH pin on one end of each wire.
3. Push the pins into a JST-XHP-2 connector.
4. Solder the other ends to a 4cm speaker (4 ohm, 3 watt).

| Pin   | Description       | Wire color    |
| --:   | --                | --            |
| 1     | To speaker        | Brown         |
| 2     | To speaker        | Brown         |

![](speaker%20cable.jpg)

## Control board J5 to GX12-5 connector

1. Cut 5 wires of 14cm.
2. Crimp a JST-XH pin on one end of each wire.
3. Push the pins into a JST-XHP-5 connector.
4. Solder the other ends to the GX12-5 connector.

| Pin   | Description       | Wire color    |
| --:   | --                | --            |
| 1     | shake             | Blue          |
| 2     | NTC               | White         |
| 3     | ESD               | Green         |
| 4     | T12-              | Black         |
| 5     | T12+              | Red           |

![](gx12-5%20cable.jpg)

## Control board J1 to Display Adapter J1

1. Cut 14cm of 14-pin ribbon cable with a 1.27mm pitch.
2. Turn the two IDC-14 connectors so that one polarizing key points away from the center of the cable and the other key points to the center.
3. Align pin 1 of the cable with pin 1 of both connectors. A triangle on the connector marks pin 1.
4. Crimp the connectors on the cable.

![](idc-14%20cable.jpg)

# Testing

Do the tests in this order. Stop when a measurement is wrong, and find the cause before you continue.

## Prepare

1. Push the T12 tip firmly into the (KSGER) T12 handle.
2. Connect the handle to the GX12-5 socket.
3. Connect the JST-XH connector of the GX12-5 socket to J5 on the control board.
4. Connect the power supply board to the control board. Do not switch the power on.

## Test the handle without power

Measure the resistance between these points:

| From                | To                                 | Expected   |
| --                  | --                                 | --         |
| Tip of the iron     | GND on the control board (J6)      | About 60kΩ |
| Tip of the iron     | EARTH on the power supply board (J1) | 1MΩ      |
| J5 pin 4 (black)    | J5 pin 5 (red)                     | 8Ω, the heater |
| J5 pin 4 (black)    | J5 pin 2 (white)                   | About 5kΩ at 22°C (71.6°F), the NTC |

If the heater does not measure 8Ω, push the tip firmly into the handle and measure again.

Test the thermocouple:

1. Do not touch the handle and the tip for half an hour.
2. Measure the voltage between J5 pin 4 (black) and pin 5 (red) in the mV range. It is 0mV.
3. Hold the cold tip in your hand. The voltage rises, possibly to 0.1mV. Some voltmeters cannot measure a voltage this small.
4. For a larger voltage, heat the tip with a flame for a few seconds. Do not touch the hot tip.

Test the tilt sensor. Measure the resistance between J5 pin 1 (blue) and pin 3 (green):

- Iron points up: about 250kΩ.
- Iron points down: less than 100Ω.

If all values are correct, the handle is connected correctly.

## Test the power supply without modules

1. Connect the speaker to J2 on the control board.
2. Connect the power switch to J2 on the power supply board.
3. Connect J1 on the display adapter to J1 on the control board.
4. Make sure that modules A1 and A3 are not plugged in. All other connectors are plugged in.
5. Set your lab power supply to 0V with a current limit of 100mA.
6. Connect the positive lead to the right leg of F1 on the power supply board. Connect the negative lead to GND, for example the middle pin of U1.
7. Slowly increase the voltage to 6V. LED D4 lights up. The 5V pin on J4 measures 5.2V.
8. Increase the voltage to 24V. The current stays below 10mA.
9. Switch off the lab power supply.

## Test with modules

1. Flash [the firmware](firmware/README.md) to A1 (ESP32) and A3 (SAMD21). Do this before you plug the modules into the control board.
2. Plug in A1 and A3. Both USB connectors point to the center of the control board.
3. Set the lab power supply to 0V with a current limit of 250mA.
4. Increase the voltage to about 6V. The display, both blue LEDs on A3 and the red LED on A3 turn on. The current is about 200mA.
5. Increase the voltage to 24V. The current is about 60mA.
6. Measure the 3V3 pin on J6. It measures 3.3V.

## Test the heating

You need a power supply that can deliver 3.5A at 24V. To allow heating, switch on the power switch that is connected to J2 on the power supply board.

Did all tests pass? Reward yourself with your favorite drink or snack.

# Final assembly

There are no instructions for this step yet. Fit all parts in the 3D printed case.

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
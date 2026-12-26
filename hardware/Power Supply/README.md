![Finished Power Supply PCB](IoT12%20Power%20Supply.jpg)

The Power Supply PCB powers the IoT12 Control Board. It has a relay that switches the 24V power to the soldering iron. The Control Board controls the relay, but the relay only switches on when the user switch on J2 is closed. The user can therefore always switch off the heating, whatever the Control Board does. This matters for a soldering station that is connected to the internet.

# Warning

**⚡ Danger: mains voltage can kill you.** The top and the bottom of the PCB have exposed tracks and screw terminals that carry mains voltage.

- Do not touch the PCB while it is connected to mains power.
- A fault can set your house on fire.
- You build and use this PCB at your own risk.

My advice: do not use this PCB.

# Assembly instructions Power Supply

Use the [interactive BOM](bom/ibom.html) to find the value and position of each component.

## Solder the components

1. Solder all SMD components, from the smallest to the tallest.
2. Solder all through-hole components, from the smallest to the tallest. Do not solder the Mean Well power supply module (PS1) yet.
3. Clean the PCB.

The result looks like this:

![PCB without PS1](IoT12%20Power%20Supply%20-%20without%20ps1.jpg)

## Test without mains voltage

1. Set a lab power supply to 24V with a current limit of 100mA.
2. Connect it to the output pads of PS1. You can also connect the positive lead to the right leg of F1. LED D4 lights up and the current is less than 10mA.
3. Measure the 5V pin. It measures about 5.2V.
4. Put a jumper on J2.
5. Connect 3.3V to the '+24V ON' pin of J3, and connect its ground to GND. LED D5 lights up, the relay clicks and the current rises to about 20mA.
6. If all values are correct, disconnect the 24V and solder PS1.
7. Measure the resistance between GND on J3 and Earth on J1. It is 1MΩ.
8. Measure between GND on J3 and both L and N on J1. There is no connection.

## Test with mains voltage

1. Place the PCB on insulating material.
2. Make sure that the mains cable is not plugged into the wall socket. Use a cable with an earth wire.
3. Connect the wires of the mains cable to J1. Connect each wire to the correct screw terminal. The labels are on the top and the bottom of the PCB, and in the PCB design files.
4. Connect a multimeter to the right leg of F1 and GND to measure the voltage.
5. ⚡ Plug the mains cable into the wall socket. Do not touch the PCB or the multimeter leads. LED D4 lights up and the multimeter reads 24V.
6. Unplug the mains cable from the wall socket.
7. Wait until LED D4 is off. The capacitors in the Mean Well power supply hold a charge and discharge slowly.
8. Disconnect the multimeter.

# Pinout J1, high voltage side

AC power input.

| Pin # | Description                                       |
| ----- | ------------------------------------------------- |
| 1     | Earth, connected with 990KΩ resistor array to GND |
| 2     | AC line                                           |
| 3     | AC neutral                                        |

# Pinout J2, 24v interlock switch

The switch is in series with 24V_ON, so the user can always switch off the power to the heater.

| Pin # | Description |
| ----- | ----------- |
| 1     | 24V_ON      |
| 2     | 24V_ON      |

# Pinout J3, Board-to-board

Connects to the control board.

| Pin # | Description        |
| ----- | ------------------ |
| 1     | 24V switched power |
| 2     | 5V always on       |
| 3     | GND                |
| 4     | 24V_ON             |

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)

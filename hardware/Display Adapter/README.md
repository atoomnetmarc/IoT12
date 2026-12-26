# Display Adapter

This PCB connects the TFT display to the control board.

![Display adapter rendering](Display%20Adapter-render.jpg)

# Soldering

1. Bridge J1 on the TFT PCB. This selects 3.3V operation. Do this before you solder the adapter board to the TFT.
2. Solder the header to the adapter board. Use the [BOM](bom/ibom.html) to find its position.

![Adapter board with the header, the only component on the BOM.](solder%20header.jpg)

3. Stick a sticky pad, about 2.4mm high, on the bottom of the adapter board.

![Sticky pad on the bottom of the adapter board. The pad in the picture is 4mm.](stick-y%20pad%20onto.jpg)

4. Solder the adapter board to the back of the TFT display.

![Adapter board soldered to the back of the TFT display.](solder%20adapter%20to%20tft.jpg)

# Pinout J1, Board-to-board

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

# Pinout J2, Display

Connects to the ILI9341 2.8" touch TFT. The direction is seen from the adapter board.

| Pin# | Description | Direction |
| ---- | ----------- | --------- |
| 1    | +3.3V       | Power     |
| 2    | GND         | Power     |
| 3    | TFT_CS      | Out       |
| 4    | TFT_RST     | Out       |
| 5    | TFT_DC      | Out       |
| 6    | TFT_MOSI    | Out       |
| 7    | TFT_SCLK    | Out       |
| 8    | TFT_LED     | Out       |
| 9    | TFT_MISO    | In        |
| 10   | TFT_SCLK    | Out       |
| 11   | TOUCH_CS    | Out       |
| 12   | TFT_MOSI    | Out       |
| 13   | TFT_MISO    | In        |
| 14   | TOUCH_IRQ   | In        |

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)

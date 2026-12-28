import type { ThemeDefinition } from "./contracts";

// Bright starter packs. See docs/ASSETS-BRIGHT.md for the art and crop contract.
export const brightThemes: ThemeDefinition[] = [
  {
    "id": "classroom",
    "name": "Sunny Classroom",
    "description": "Gather bright school supplies on a sunny maple desk.",
    "palette": {
      "bg": "#fcf5e5",
      "ui": "#fffbee",
      "accent": "#07665d",
      "text": "#193835",
      "scene": "#f5d79f"
    },
    "background": "assets/classroom/background.webp",
    "items": [
      {
        "typeId": "crayon",
        "label": "Crayons",
        "variants": [
          "assets/classroom/crayon-1.webp",
          "assets/classroom/crayon-2.webp",
          "assets/classroom/crayon-3.webp",
          "assets/classroom/crayon-4.webp"
        ]
      },
      {
        "typeId": "glue",
        "label": "Glue bottles",
        "variants": [
          "assets/classroom/glue-1.webp",
          "assets/classroom/glue-2.webp",
          "assets/classroom/glue-3.webp",
          "assets/classroom/glue-4.webp"
        ]
      },
      {
        "typeId": "scissors",
        "label": "Scissors",
        "variants": [
          "assets/classroom/scissors-1.webp",
          "assets/classroom/scissors-2.webp",
          "assets/classroom/scissors-3.webp",
          "assets/classroom/scissors-4.webp"
        ]
      },
      {
        "typeId": "ruler",
        "label": "Rulers",
        "variants": [
          "assets/classroom/ruler-1.webp",
          "assets/classroom/ruler-2.webp",
          "assets/classroom/ruler-3.webp",
          "assets/classroom/ruler-4.webp"
        ]
      },
      {
        "typeId": "notebook",
        "label": "Notebooks",
        "variants": [
          "assets/classroom/notebook-1.webp",
          "assets/classroom/notebook-2.webp",
          "assets/classroom/notebook-3.webp",
          "assets/classroom/notebook-4.webp"
        ]
      },
      {
        "typeId": "eraser",
        "label": "Erasers",
        "variants": [
          "assets/classroom/eraser-1.webp",
          "assets/classroom/eraser-2.webp",
          "assets/classroom/eraser-3.webp",
          "assets/classroom/eraser-4.webp"
        ]
      },
      {
        "typeId": "apple",
        "label": "Apples",
        "variants": [
          "assets/classroom/apple-1.webp",
          "assets/classroom/apple-2.webp",
          "assets/classroom/apple-3.webp",
          "assets/classroom/apple-4.webp"
        ]
      },
      {
        "typeId": "bell",
        "label": "Desk bells",
        "variants": [
          "assets/classroom/bell-1.webp",
          "assets/classroom/bell-2.webp",
          "assets/classroom/bell-3.webp",
          "assets/classroom/bell-4.webp"
        ]
      }
    ]
  },
  {
    "id": "craft",
    "name": "Rainbow Craft Studio",
    "description": "Find treasures in a rainbow studio of ribbon, wool and paint.",
    "palette": {
      "bg": "#f7eefb",
      "ui": "#fffbff",
      "accent": "#744598",
      "text": "#342043",
      "scene": "#cdb8db"
    },
    "background": "assets/craft/background.webp",
    "items": [
      {
        "typeId": "spool",
        "label": "Spools",
        "variants": [
          "assets/craft/spool-1.webp",
          "assets/craft/spool-2.webp",
          "assets/craft/spool-3.webp",
          "assets/craft/spool-4.webp"
        ]
      },
      {
        "typeId": "button",
        "label": "Buttons",
        "variants": [
          "assets/craft/button-1.webp",
          "assets/craft/button-2.webp",
          "assets/craft/button-3.webp",
          "assets/craft/button-4.webp"
        ]
      },
      {
        "typeId": "yarn",
        "label": "Yarn balls",
        "variants": [
          "assets/craft/yarn-1.webp",
          "assets/craft/yarn-2.webp",
          "assets/craft/yarn-3.webp",
          "assets/craft/yarn-4.webp"
        ]
      },
      {
        "typeId": "palette",
        "label": "Palettes",
        "variants": [
          "assets/craft/palette-1.webp",
          "assets/craft/palette-2.webp",
          "assets/craft/palette-3.webp",
          "assets/craft/palette-4.webp"
        ]
      },
      {
        "typeId": "brush",
        "label": "Paintbrushes",
        "variants": [
          "assets/craft/brush-1.webp",
          "assets/craft/brush-2.webp",
          "assets/craft/brush-3.webp",
          "assets/craft/brush-4.webp"
        ]
      },
      {
        "typeId": "tape",
        "label": "Tape rolls",
        "variants": [
          "assets/craft/tape-1.webp",
          "assets/craft/tape-2.webp",
          "assets/craft/tape-3.webp",
          "assets/craft/tape-4.webp"
        ]
      },
      {
        "typeId": "bow",
        "label": "Ribbon bows",
        "variants": [
          "assets/craft/bow-1.webp",
          "assets/craft/bow-2.webp",
          "assets/craft/bow-3.webp",
          "assets/craft/bow-4.webp"
        ]
      },
      {
        "typeId": "pin",
        "label": "Clothespins",
        "variants": [
          "assets/craft/pin-1.webp",
          "assets/craft/pin-2.webp",
          "assets/craft/pin-3.webp",
          "assets/craft/pin-4.webp"
        ]
      }
    ]
  },
  {
    "id": "bakery",
    "name": "Cozy Bakery",
    "description": "Pick out little patisserie treats at a sun-warmed pastry counter.",
    "palette": {
      "bg": "#fff4e8",
      "ui": "#fffaf2",
      "accent": "#9d3c57",
      "text": "#4a3138",
      "scene": "#f7dac3"
    },
    "background": "assets/bakery/background.webp",
    "items": [
      {
        "typeId": "croissant",
        "label": "Croissants",
        "variants": [
          "assets/bakery/croissant-1.webp",
          "assets/bakery/croissant-2.webp",
          "assets/bakery/croissant-3.webp",
          "assets/bakery/croissant-4.webp"
        ]
      },
      {
        "typeId": "cupcake",
        "label": "Cupcakes",
        "variants": [
          "assets/bakery/cupcake-1.webp",
          "assets/bakery/cupcake-2.webp",
          "assets/bakery/cupcake-3.webp",
          "assets/bakery/cupcake-4.webp"
        ]
      },
      {
        "typeId": "macaron",
        "label": "Macarons",
        "variants": [
          "assets/bakery/macaron-1.webp",
          "assets/bakery/macaron-2.webp",
          "assets/bakery/macaron-3.webp",
          "assets/bakery/macaron-4.webp"
        ]
      },
      {
        "typeId": "pretzel",
        "label": "Pretzels",
        "variants": [
          "assets/bakery/pretzel-1.webp",
          "assets/bakery/pretzel-2.webp",
          "assets/bakery/pretzel-3.webp",
          "assets/bakery/pretzel-4.webp"
        ]
      },
      {
        "typeId": "whisk",
        "label": "Whisks",
        "variants": [
          "assets/bakery/whisk-1.webp",
          "assets/bakery/whisk-2.webp",
          "assets/bakery/whisk-3.webp",
          "assets/bakery/whisk-4.webp"
        ]
      },
      {
        "typeId": "rolling-pin",
        "label": "Rolling pins",
        "variants": [
          "assets/bakery/rolling-pin-1.webp",
          "assets/bakery/rolling-pin-2.webp",
          "assets/bakery/rolling-pin-3.webp",
          "assets/bakery/rolling-pin-4.webp"
        ]
      },
      {
        "typeId": "mitt",
        "label": "Oven mitts",
        "variants": [
          "assets/bakery/mitt-1.webp",
          "assets/bakery/mitt-2.webp",
          "assets/bakery/mitt-3.webp",
          "assets/bakery/mitt-4.webp"
        ]
      },
      {
        "typeId": "strawberry",
        "label": "Strawberries",
        "variants": [
          "assets/bakery/strawberry-1.webp",
          "assets/bakery/strawberry-2.webp",
          "assets/bakery/strawberry-3.webp",
          "assets/bakery/strawberry-4.webp"
        ]
      }
    ]
  }
];

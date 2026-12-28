import type { ThemeDefinition } from "./contracts";

// Bright starter packs. See docs/ASSETS-EXPANSION-BRIGHT.md for the art and crop contract.
export const expansionBrightThemes: ThemeDefinition[] = [
  {
    "id": "toy-shop",
    "name": "Clever Toy Workshop",
    "description": "Sort charming little playthings in a colorful hobby shop.",
    "palette": {
      "bg": "#f1f7f0",
      "ui": "#fffdf5",
      "accent": "#12675c",
      "text": "#193b39",
      "scene": "#dedfcd"
    },
    "background": "assets/toy-shop/background.webp",
    "playArea": {
      "x": 0.04,
      "y": 0.29,
      "width": 0.92,
      "height": 0.67
    },
    "items": [
      {
        "typeId": "toy-car",
        "label": "Toy cars",
        "variants": [
          "assets/toy-shop/toy-car-1.webp",
          "assets/toy-shop/toy-car-2.webp"
        ]
      },
      {
        "typeId": "spinning-top",
        "label": "Spinning tops",
        "variants": [
          "assets/toy-shop/spinning-top-1.webp",
          "assets/toy-shop/spinning-top-2.webp"
        ]
      },
      {
        "typeId": "toy-plane",
        "label": "Toy planes",
        "variants": [
          "assets/toy-shop/toy-plane-1.webp",
          "assets/toy-shop/toy-plane-2.webp"
        ]
      },
      {
        "typeId": "teddy",
        "label": "Teddy bears",
        "variants": [
          "assets/toy-shop/teddy-1.webp",
          "assets/toy-shop/teddy-2.webp"
        ]
      },
      {
        "typeId": "rubber-duck",
        "label": "Rubber ducks",
        "variants": [
          "assets/toy-shop/rubber-duck-1.webp",
          "assets/toy-shop/rubber-duck-2.webp"
        ]
      },
      {
        "typeId": "dice",
        "label": "Dice",
        "variants": [
          "assets/toy-shop/dice-1.webp",
          "assets/toy-shop/dice-2.webp"
        ]
      },
      {
        "typeId": "robot",
        "label": "Toy robots",
        "variants": [
          "assets/toy-shop/robot-1.webp",
          "assets/toy-shop/robot-2.webp"
        ]
      },
      {
        "typeId": "jigsaw",
        "label": "Puzzle pieces",
        "variants": [
          "assets/toy-shop/jigsaw-1.webp",
          "assets/toy-shop/jigsaw-2.webp"
        ]
      }
    ]
  },
  {
    "id": "kitchen",
    "name": "Market Day Kitchen",
    "description": "Gather colorful pantry goods and utensils on a fresh kitchen counter.",
    "palette": {
      "bg": "#f4f5e8",
      "ui": "#fffdf4",
      "accent": "#576533",
      "text": "#303c26",
      "scene": "#e0e5cc"
    },
    "background": "assets/kitchen/background.webp",
    "playArea": {
      "x": 0.04,
      "y": 0.23,
      "width": 0.92,
      "height": 0.73
    },
    "items": [
      {
        "typeId": "mug",
        "label": "Mugs",
        "variants": [
          "assets/kitchen/mug-1.webp",
          "assets/kitchen/mug-2.webp"
        ]
      },
      {
        "typeId": "teapot",
        "label": "Teapots",
        "variants": [
          "assets/kitchen/teapot-1.webp",
          "assets/kitchen/teapot-2.webp"
        ]
      },
      {
        "typeId": "tomato",
        "label": "Tomatoes",
        "variants": [
          "assets/kitchen/tomato-1.webp",
          "assets/kitchen/tomato-2.webp"
        ]
      },
      {
        "typeId": "pasta",
        "label": "Pasta packets",
        "variants": [
          "assets/kitchen/pasta-1.webp",
          "assets/kitchen/pasta-2.webp"
        ]
      },
      {
        "typeId": "timer",
        "label": "Kitchen timers",
        "variants": [
          "assets/kitchen/timer-1.webp",
          "assets/kitchen/timer-2.webp"
        ]
      },
      {
        "typeId": "colander",
        "label": "Colanders",
        "variants": [
          "assets/kitchen/colander-1.webp",
          "assets/kitchen/colander-2.webp"
        ]
      },
      {
        "typeId": "ladle",
        "label": "Ladles",
        "variants": [
          "assets/kitchen/ladle-1.webp",
          "assets/kitchen/ladle-2.webp"
        ]
      },
      {
        "typeId": "cutting-board",
        "label": "Cutting boards",
        "variants": [
          "assets/kitchen/cutting-board-1.webp",
          "assets/kitchen/cutting-board-2.webp"
        ]
      }
    ]
  },
  {
    "id": "garden-shop",
    "name": "Petal & Leaf",
    "description": "Tend a lively florist's bench with pretty blooms and useful garden treasures.",
    "palette": {
      "bg": "#f0f5eb",
      "ui": "#fcfff5",
      "accent": "#52713d",
      "text": "#263e30",
      "scene": "#d6ddbd"
    },
    "background": "assets/garden-shop/background.webp",
    "playArea": {
      "x": 0.04,
      "y": 0.3,
      "width": 0.92,
      "height": 0.65
    },
    "items": [
      {
        "typeId": "succulent",
        "label": "Succulents",
        "variants": [
          "assets/garden-shop/succulent-1.webp",
          "assets/garden-shop/succulent-2.webp"
        ]
      },
      {
        "typeId": "trowel",
        "label": "Trowels",
        "variants": [
          "assets/garden-shop/trowel-1.webp",
          "assets/garden-shop/trowel-2.webp"
        ]
      },
      {
        "typeId": "watering-can",
        "label": "Watering cans",
        "variants": [
          "assets/garden-shop/watering-can-1.webp",
          "assets/garden-shop/watering-can-2.webp"
        ]
      },
      {
        "typeId": "garden-glove",
        "label": "Garden gloves",
        "variants": [
          "assets/garden-shop/garden-glove-1.webp",
          "assets/garden-shop/garden-glove-2.webp"
        ]
      },
      {
        "typeId": "daisy",
        "label": "Daisies",
        "variants": [
          "assets/garden-shop/daisy-1.webp",
          "assets/garden-shop/daisy-2.webp"
        ]
      },
      {
        "typeId": "mister",
        "label": "Plant misters",
        "variants": [
          "assets/garden-shop/mister-1.webp",
          "assets/garden-shop/mister-2.webp"
        ]
      },
      {
        "typeId": "secateurs",
        "label": "Pruning shears",
        "variants": [
          "assets/garden-shop/secateurs-1.webp",
          "assets/garden-shop/secateurs-2.webp"
        ]
      },
      {
        "typeId": "seed-packet",
        "label": "Seed packets",
        "variants": [
          "assets/garden-shop/seed-packet-1.webp",
          "assets/garden-shop/seed-packet-2.webp"
        ]
      }
    ]
  }
];

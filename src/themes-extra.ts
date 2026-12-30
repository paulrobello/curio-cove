import type { ItemType } from "./contracts";

// Original, theme-specific art. Existing category IDs and variant indices are never reordered.
export const extraItems: Readonly<Record<string, readonly ItemType[]>> = {
	classroom: [
		{
			typeId: "pencil",
			label: "Pencils",
			variants: [
				"assets/classroom/pencil-1.webp",
				"assets/classroom/pencil-2.webp",
			],
			sizeScale: 1.35,
			upright: false,
		},
		{
			typeId: "backpack",
			label: "Backpacks",
			variants: [
				"assets/classroom/backpack-1.webp",
				"assets/classroom/backpack-2.webp",
			],
			sizeScale: 2.23,
			upright: true,
		},
		{
			typeId: "globe",
			label: "Globes",
			variants: [
				"assets/classroom/globe-1.webp",
				"assets/classroom/globe-2.webp",
			],
			sizeScale: 1.79,
			upright: true,
		},
		{
			typeId: "stapler",
			label: "Staplers",
			variants: [
				"assets/classroom/stapler-1.webp",
				"assets/classroom/stapler-2.webp",
			],
			sizeScale: 1.18,
			upright: false,
		},
		{
			typeId: "sharpener",
			label: "Sharpeners",
			variants: [
				"assets/classroom/sharpener-1.webp",
				"assets/classroom/sharpener-2.webp",
			],
			sizeScale: 0.76,
			upright: false,
		},
		{
			typeId: "calculator",
			label: "Calculators",
			variants: [
				"assets/classroom/calculator-1.webp",
				"assets/classroom/calculator-2.webp",
			],
			sizeScale: 1.48,
			upright: false,
		},
		{
			typeId: "lunchbox",
			label: "Lunchboxes",
			variants: [
				"assets/classroom/lunchbox-1.webp",
				"assets/classroom/lunchbox-2.webp",
			],
			sizeScale: 1.82,
			upright: true,
		},
		{
			typeId: "magnifier",
			label: "Magnifiers",
			variants: [
				"assets/classroom/magnifier-1.webp",
				"assets/classroom/magnifier-2.webp",
			],
			sizeScale: 1.12,
			upright: false,
		},
	],
	antique: [
		{
			typeId: "mirror",
			label: "Hand mirrors",
			variants: [
				"assets/antique/mirror-1.webp",
				"assets/antique/mirror-2.webp",
			],
			sizeScale: 1.3,
			upright: false,
		},
		{
			typeId: "mantel-clock",
			label: "Mantel clocks",
			variants: [
				"assets/antique/mantel-clock-1.webp",
				"assets/antique/mantel-clock-2.webp",
			],
			sizeScale: 1.89,
			upright: true,
		},
		{
			typeId: "candleholder",
			label: "Candleholders",
			variants: [
				"assets/antique/candleholder-1.webp",
				"assets/antique/candleholder-2.webp",
			],
			sizeScale: 1.39,
			upright: true,
		},
		{
			typeId: "vase",
			label: "Vases",
			variants: ["assets/antique/vase-1.webp", "assets/antique/vase-2.webp"],
			sizeScale: 1.93,
			upright: true,
		},
		{
			typeId: "padlock",
			label: "Padlocks",
			variants: [
				"assets/antique/padlock-1.webp",
				"assets/antique/padlock-2.webp",
			],
			sizeScale: 0.88,
			upright: false,
		},
		{
			typeId: "picture-frame",
			label: "Picture frames",
			variants: [
				"assets/antique/picture-frame-1.webp",
				"assets/antique/picture-frame-2.webp",
			],
			sizeScale: 1.73,
			upright: true,
		},
		{
			typeId: "brooch",
			label: "Brooches",
			variants: [
				"assets/antique/brooch-1.webp",
				"assets/antique/brooch-2.webp",
			],
			sizeScale: 0.75,
			upright: false,
		},
		{
			typeId: "compass-box",
			label: "Compasses",
			variants: [
				"assets/antique/compass-box-1.webp",
				"assets/antique/compass-box-2.webp",
			],
			sizeScale: 1.02,
			upright: false,
		},
	],
	craft: [
		{
			typeId: "glue-gun",
			label: "Glue guns",
			variants: [
				"assets/craft/glue-gun-1.webp",
				"assets/craft/glue-gun-2.webp",
			],
			sizeScale: 1.45,
			upright: false,
		},
		{
			typeId: "pincushion",
			label: "Pincushions",
			variants: [
				"assets/craft/pincushion-1.webp",
				"assets/craft/pincushion-2.webp",
			],
			sizeScale: 1.05,
			upright: true,
		},
		{
			typeId: "embroidery-hoop",
			label: "Embroidery hoops",
			variants: [
				"assets/craft/embroidery-hoop-1.webp",
				"assets/craft/embroidery-hoop-2.webp",
			],
			sizeScale: 1.65,
			upright: false,
		},
		{
			typeId: "fabric",
			label: "Fabric swatches",
			variants: ["assets/craft/fabric-1.webp", "assets/craft/fabric-2.webp"],
			sizeScale: 1.96,
			upright: false,
		},
		{
			typeId: "thimble",
			label: "Thimbles",
			variants: ["assets/craft/thimble-1.webp", "assets/craft/thimble-2.webp"],
			sizeScale: 0.74,
			upright: true,
		},
		{
			typeId: "crochet-hook",
			label: "Crochet hooks",
			variants: [
				"assets/craft/crochet-hook-1.webp",
				"assets/craft/crochet-hook-2.webp",
			],
			sizeScale: 1.23,
			upright: false,
		},
		{
			typeId: "craft-punch",
			label: "Craft punches",
			variants: [
				"assets/craft/craft-punch-1.webp",
				"assets/craft/craft-punch-2.webp",
			],
			sizeScale: 1.1,
			upright: false,
		},
		{
			typeId: "bead-box",
			label: "Bead boxes",
			variants: [
				"assets/craft/bead-box-1.webp",
				"assets/craft/bead-box-2.webp",
			],
			sizeScale: 1.65,
			upright: true,
		},
	],
	poolside: [
		{
			typeId: "beach-bag",
			label: "Beach bags",
			variants: [
				"assets/poolside/beach-bag-1.webp",
				"assets/poolside/beach-bag-2.webp",
			],
			sizeScale: 2.2,
			upright: true,
		},
		{
			typeId: "swim-goggles",
			label: "Swim goggles",
			variants: [
				"assets/poolside/swim-goggles-1.webp",
				"assets/poolside/swim-goggles-2.webp",
			],
			sizeScale: 1.14,
			upright: false,
		},
		{
			typeId: "swim-ring",
			label: "Swim rings",
			variants: [
				"assets/poolside/swim-ring-1.webp",
				"assets/poolside/swim-ring-2.webp",
			],
			sizeScale: 2.1,
			upright: false,
		},
		{
			typeId: "snorkel",
			label: "Snorkels",
			variants: [
				"assets/poolside/snorkel-1.webp",
				"assets/poolside/snorkel-2.webp",
			],
			sizeScale: 1.5,
			upright: false,
		},
		{
			typeId: "beach-bucket",
			label: "Beach buckets",
			variants: [
				"assets/poolside/beach-bucket-1.webp",
				"assets/poolside/beach-bucket-2.webp",
			],
			sizeScale: 1.7,
			upright: true,
		},
		{
			typeId: "sand-shovel",
			label: "Sand shovels",
			variants: [
				"assets/poolside/sand-shovel-1.webp",
				"assets/poolside/sand-shovel-2.webp",
			],
			sizeScale: 1.35,
			upright: false,
		},
		{
			typeId: "popsicle",
			label: "Ice pops",
			variants: [
				"assets/poolside/popsicle-1.webp",
				"assets/poolside/popsicle-2.webp",
			],
			sizeScale: 1.05,
			upright: false,
		},
		{
			typeId: "swim-fin",
			label: "Swim fins",
			variants: [
				"assets/poolside/swim-fin-1.webp",
				"assets/poolside/swim-fin-2.webp",
			],
			sizeScale: 1.67,
			upright: false,
		},
	],
	bakery: [
		{
			typeId: "bread-loaf",
			label: "Bread loaves",
			variants: [
				"assets/bakery/bread-loaf-1.webp",
				"assets/bakery/bread-loaf-2.webp",
			],
			sizeScale: 1.85,
			upright: false,
		},
		{
			typeId: "doughnut",
			label: "Doughnuts",
			variants: [
				"assets/bakery/doughnut-1.webp",
				"assets/bakery/doughnut-2.webp",
			],
			sizeScale: 1.07,
			upright: false,
		},
		{
			typeId: "cookie",
			label: "Cookies",
			variants: ["assets/bakery/cookie-1.webp", "assets/bakery/cookie-2.webp"],
			sizeScale: 0.79,
			upright: false,
		},
		{
			typeId: "mini-pie",
			label: "Pies",
			variants: [
				"assets/bakery/mini-pie-1.webp",
				"assets/bakery/mini-pie-2.webp",
			],
			sizeScale: 1.31,
			upright: false,
		},
		{
			typeId: "piping-bag",
			label: "Piping bags",
			variants: [
				"assets/bakery/piping-bag-1.webp",
				"assets/bakery/piping-bag-2.webp",
			],
			sizeScale: 1.45,
			upright: false,
		},
		{
			typeId: "flour-sack",
			label: "Flour sacks",
			variants: [
				"assets/bakery/flour-sack-1.webp",
				"assets/bakery/flour-sack-2.webp",
			],
			sizeScale: 1.65,
			upright: true,
		},
		{
			typeId: "mixing-bowl",
			label: "Mixing bowls",
			variants: [
				"assets/bakery/mixing-bowl-1.webp",
				"assets/bakery/mixing-bowl-2.webp",
			],
			sizeScale: 1.76,
			upright: true,
		},
		{
			typeId: "pastry-brush",
			label: "Pastry brushes",
			variants: [
				"assets/bakery/pastry-brush-1.webp",
				"assets/bakery/pastry-brush-2.webp",
			],
			sizeScale: 1.32,
			upright: false,
		},
	],
	"toy-shop": [
		{
			typeId: "toy-train",
			label: "Toy trains",
			variants: [
				"assets/toy-shop/toy-train-1.webp",
				"assets/toy-shop/toy-train-2.webp",
			],
			sizeScale: 1.71,
			upright: false,
		},
		{
			typeId: "toy-rocket",
			label: "Toy rockets",
			variants: [
				"assets/toy-shop/toy-rocket-1.webp",
				"assets/toy-shop/toy-rocket-2.webp",
			],
			sizeScale: 1.8,
			upright: true,
		},
		{
			typeId: "toy-drum",
			label: "Toy drums",
			variants: [
				"assets/toy-shop/toy-drum-1.webp",
				"assets/toy-shop/toy-drum-2.webp",
			],
			sizeScale: 1.65,
			upright: true,
		},
		{
			typeId: "xylophone",
			label: "Xylophones",
			variants: [
				"assets/toy-shop/xylophone-1.webp",
				"assets/toy-shop/xylophone-2.webp",
			],
			sizeScale: 1.85,
			upright: false,
		},
		{
			typeId: "block-tower",
			label: "Block towers",
			variants: [
				"assets/toy-shop/block-tower-1.webp",
				"assets/toy-shop/block-tower-2.webp",
			],
			sizeScale: 1.67,
			upright: true,
		},
		{
			typeId: "yo-yo",
			label: "Yo-yos",
			variants: [
				"assets/toy-shop/yo-yo-1.webp",
				"assets/toy-shop/yo-yo-2.webp",
			],
			sizeScale: 0.93,
			upright: false,
		},
		{
			typeId: "toy-boat",
			label: "Toy boats",
			variants: [
				"assets/toy-shop/toy-boat-1.webp",
				"assets/toy-shop/toy-boat-2.webp",
			],
			sizeScale: 1.75,
			upright: false,
		},
		{
			typeId: "play-ball",
			label: "Play balls",
			variants: [
				"assets/toy-shop/play-ball-1.webp",
				"assets/toy-shop/play-ball-2.webp",
			],
			sizeScale: 1.23,
			upright: false,
		},
	],
	kitchen: [
		{
			typeId: "frying-pan",
			label: "Frying pans",
			variants: [
				"assets/kitchen/frying-pan-1.webp",
				"assets/kitchen/frying-pan-2.webp",
			],
			sizeScale: 1.98,
			upright: false,
		},
		{
			typeId: "dinner-plate",
			label: "Dinner plates",
			variants: [
				"assets/kitchen/dinner-plate-1.webp",
				"assets/kitchen/dinner-plate-2.webp",
			],
			sizeScale: 1.75,
			upright: false,
		},
		{
			typeId: "blender",
			label: "Blenders",
			variants: [
				"assets/kitchen/blender-1.webp",
				"assets/kitchen/blender-2.webp",
			],
			sizeScale: 2.05,
			upright: true,
		},
		{
			typeId: "spatula",
			label: "Spatulas",
			variants: [
				"assets/kitchen/spatula-1.webp",
				"assets/kitchen/spatula-2.webp",
			],
			sizeScale: 1.56,
			upright: false,
		},
		{
			typeId: "chef-knife",
			label: "Kitchen knives",
			variants: [
				"assets/kitchen/chef-knife-1.webp",
				"assets/kitchen/chef-knife-2.webp",
			],
			sizeScale: 1.65,
			upright: false,
		},
		{
			typeId: "lemon",
			label: "Lemons",
			variants: ["assets/kitchen/lemon-1.webp", "assets/kitchen/lemon-2.webp"],
			sizeScale: 0.91,
			upright: false,
		},
		{
			typeId: "pepper-mill",
			label: "Pepper mills",
			variants: [
				"assets/kitchen/pepper-mill-1.webp",
				"assets/kitchen/pepper-mill-2.webp",
			],
			sizeScale: 1.28,
			upright: true,
		},
		{
			typeId: "cooking-pot",
			label: "Cooking pots",
			variants: [
				"assets/kitchen/cooking-pot-1.webp",
				"assets/kitchen/cooking-pot-2.webp",
			],
			sizeScale: 1.98,
			upright: true,
		},
	],
	"garden-shop": [
		{
			typeId: "garden-boot",
			label: "Garden boots",
			variants: [
				"assets/garden-shop/garden-boot-1.webp",
				"assets/garden-shop/garden-boot-2.webp",
			],
			sizeScale: 1.78,
			upright: false,
		},
		{
			typeId: "garden-rake",
			label: "Garden rakes",
			variants: [
				"assets/garden-shop/garden-rake-1.webp",
				"assets/garden-shop/garden-rake-2.webp",
			],
			sizeScale: 1.92,
			upright: false,
		},
		{
			typeId: "seedling-tray",
			label: "Seedling trays",
			variants: [
				"assets/garden-shop/seedling-tray-1.webp",
				"assets/garden-shop/seedling-tray-2.webp",
			],
			sizeScale: 1.83,
			upright: false,
		},
		{
			typeId: "wheelbarrow",
			label: "Wheelbarrows",
			variants: [
				"assets/garden-shop/wheelbarrow-1.webp",
				"assets/garden-shop/wheelbarrow-2.webp",
			],
			sizeScale: 2.35,
			upright: true,
		},
		{
			typeId: "garden-twine",
			label: "Garden twine",
			variants: [
				"assets/garden-shop/garden-twine-1.webp",
				"assets/garden-shop/garden-twine-2.webp",
			],
			sizeScale: 0.93,
			upright: false,
		},
		{
			typeId: "kneeling-pad",
			label: "Kneeling pads",
			variants: [
				"assets/garden-shop/kneeling-pad-1.webp",
				"assets/garden-shop/kneeling-pad-2.webp",
			],
			sizeScale: 1.75,
			upright: false,
		},
		{
			typeId: "empty-planter",
			label: "Flower pots",
			variants: [
				"assets/garden-shop/empty-planter-1.webp",
				"assets/garden-shop/empty-planter-2.webp",
			],
			sizeScale: 1.48,
			upright: true,
		},
		{
			typeId: "birdhouse",
			label: "Birdhouses",
			variants: [
				"assets/garden-shop/birdhouse-1.webp",
				"assets/garden-shop/birdhouse-2.webp",
			],
			sizeScale: 1.93,
			upright: true,
		},
	],
	"lost-property": [
		{
			typeId: "wallet",
			label: "Wallets",
			variants: [
				"assets/lost-property/wallet-1.webp",
				"assets/lost-property/wallet-2.webp",
			],
			sizeScale: 1.12,
			upright: false,
		},
		{
			typeId: "eyeglasses",
			label: "Eyeglasses",
			variants: [
				"assets/lost-property/eyeglasses-1.webp",
				"assets/lost-property/eyeglasses-2.webp",
			],
			sizeScale: 1.31,
			upright: false,
		},
		{
			typeId: "hat",
			label: "Hats",
			variants: [
				"assets/lost-property/hat-1.webp",
				"assets/lost-property/hat-2.webp",
			],
			sizeScale: 1.7,
			upright: false,
		},
		{
			typeId: "shoe",
			label: "Shoes",
			variants: [
				"assets/lost-property/shoe-1.webp",
				"assets/lost-property/shoe-2.webp",
			],
			sizeScale: 1.72,
			upright: false,
		},
		{
			typeId: "water-bottle",
			label: "Water bottles",
			variants: [
				"assets/lost-property/water-bottle-1.webp",
				"assets/lost-property/water-bottle-2.webp",
			],
			sizeScale: 1.32,
			upright: true,
		},
		{
			typeId: "wristwatch",
			label: "Wristwatches",
			variants: [
				"assets/lost-property/wristwatch-1.webp",
				"assets/lost-property/wristwatch-2.webp",
			],
			sizeScale: 0.86,
			upright: false,
		},
		{
			typeId: "keyring",
			label: "Keyrings",
			variants: [
				"assets/lost-property/keyring-1.webp",
				"assets/lost-property/keyring-2.webp",
			],
			sizeScale: 0.9,
			upright: false,
		},
		{
			typeId: "scarf",
			label: "Scarves",
			variants: [
				"assets/lost-property/scarf-1.webp",
				"assets/lost-property/scarf-2.webp",
			],
			sizeScale: 2.03,
			upright: false,
		},
	],
	holiday: [
		{
			typeId: "stocking",
			label: "Stockings",
			variants: [
				"assets/holiday/stocking-1.webp",
				"assets/holiday/stocking-2.webp",
			],
			sizeScale: 1.65,
			upright: false,
		},
		{
			typeId: "reindeer",
			label: "Reindeer",
			variants: [
				"assets/holiday/reindeer-1.webp",
				"assets/holiday/reindeer-2.webp",
			],
			sizeScale: 1.47,
			upright: true,
		},
		{
			typeId: "wreath",
			label: "Wreaths",
			variants: [
				"assets/holiday/wreath-1.webp",
				"assets/holiday/wreath-2.webp",
			],
			sizeScale: 1.93,
			upright: false,
		},
		{
			typeId: "pinecone",
			label: "Pinecones",
			variants: [
				"assets/holiday/pinecone-1.webp",
				"assets/holiday/pinecone-2.webp",
			],
			sizeScale: 0.92,
			upright: false,
		},
		{
			typeId: "gingerbread-house",
			label: "Gingerbread houses",
			variants: [
				"assets/holiday/gingerbread-house-1.webp",
				"assets/holiday/gingerbread-house-2.webp",
			],
			sizeScale: 2.05,
			upright: true,
		},
		{
			typeId: "snowglobe",
			label: "Snow globes",
			variants: [
				"assets/holiday/snowglobe-1.webp",
				"assets/holiday/snowglobe-2.webp",
			],
			sizeScale: 1.55,
			upright: true,
		},
		{
			typeId: "snowman",
			label: "Snowmen",
			variants: [
				"assets/holiday/snowman-1.webp",
				"assets/holiday/snowman-2.webp",
			],
			sizeScale: 1.35,
			upright: true,
		},
		{
			typeId: "nutcracker",
			label: "Nutcrackers",
			variants: [
				"assets/holiday/nutcracker-1.webp",
				"assets/holiday/nutcracker-2.webp",
			],
			sizeScale: 1.76,
			upright: true,
		},
	],
	"music-studio": [
		{
			typeId: "violin",
			label: "Violins",
			variants: [
				"assets/music-studio/violin-1.webp",
				"assets/music-studio/violin-2.webp",
			],
			sizeScale: 2.18,
			upright: false,
		},
		{
			typeId: "saxophone",
			label: "Saxophones",
			variants: [
				"assets/music-studio/saxophone-1.webp",
				"assets/music-studio/saxophone-2.webp",
			],
			sizeScale: 2.2,
			upright: false,
		},
		{
			typeId: "tambourine",
			label: "Tambourines",
			variants: [
				"assets/music-studio/tambourine-1.webp",
				"assets/music-studio/tambourine-2.webp",
			],
			sizeScale: 1.55,
			upright: false,
		},
		{
			typeId: "sheet-music",
			label: "Sheet music",
			variants: [
				"assets/music-studio/sheet-music-1.webp",
				"assets/music-studio/sheet-music-2.webp",
			],
			sizeScale: 1.73,
			upright: false,
		},
		{
			typeId: "boombox",
			label: "Boomboxes",
			variants: [
				"assets/music-studio/boombox-1.webp",
				"assets/music-studio/boombox-2.webp",
			],
			sizeScale: 2.0,
			upright: true,
		},
		{
			typeId: "trumpet",
			label: "Trumpets",
			variants: [
				"assets/music-studio/trumpet-1.webp",
				"assets/music-studio/trumpet-2.webp",
			],
			sizeScale: 1.9,
			upright: false,
		},
		{
			typeId: "maracas",
			label: "Maracas",
			variants: [
				"assets/music-studio/maracas-1.webp",
				"assets/music-studio/maracas-2.webp",
			],
			sizeScale: 1.35,
			upright: false,
		},
		{
			typeId: "flute",
			label: "Flutes",
			variants: [
				"assets/music-studio/flute-1.webp",
				"assets/music-studio/flute-2.webp",
			],
			sizeScale: 1.47,
			upright: false,
		},
	],
};

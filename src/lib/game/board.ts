import type { BoardSpace, ColorGroup } from "./types";

export const BOARD_SIZE = 40;

/** Original board definition — positions run clockwise starting at GO (id 0). */
export const BOARD_CLASSIC: readonly BoardSpace[] = [
  { id: 0, name: "Start Gate", short: "GO", type: "go" },
  { id: 1, name: "Cedar Lane", short: "Cedar", type: "property", group: "brown", price: 60, rent: [2, 10, 30, 90, 160, 250], houseCost: 50 },
  { id: 2, name: "Community Chest", short: "Chest", type: "community" },
  { id: 3, name: "Cedar Row", short: "C. Row", type: "property", group: "brown", price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { id: 4, name: "City Levy", short: "Levy", type: "tax", tax: 200 },
  { id: 5, name: "Union Rail", short: "Union", type: "railroad", price: 200 },
  { id: 6, name: "Fjord Avenue", short: "Fjord", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 7, name: "Chance", short: "Chance", type: "chance" },
  { id: 8, name: "Harbor Walk", short: "Harbor", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 9, name: "North Quay", short: "N. Quay", type: "property", group: "sky", price: 120, rent: [8, 40, 100, 300, 450, 600], houseCost: 50 },
  { id: 10, name: "Detention", short: "Jail", type: "jail" },
  { id: 11, name: "Lumen Street", short: "Lumen", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 12, name: "Power Grid", short: "Grid", type: "utility", price: 150 },
  { id: 13, name: "Aurora Drive", short: "Aurora", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 14, name: "Prism Court", short: "Prism", type: "property", group: "pink", price: 160, rent: [12, 60, 180, 500, 700, 900], houseCost: 100 },
  { id: 15, name: "Central Rail", short: "Central", type: "railroad", price: 200 },
  { id: 16, name: "Solstice Plaza", short: "Solstice", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 17, name: "Community Chest", short: "Chest", type: "community" },
  { id: 18, name: "Ember Lane", short: "Ember", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 19, name: "Cinder Way", short: "Cinder", type: "property", group: "orange", price: 200, rent: [16, 80, 220, 600, 800, 1000], houseCost: 100 },
  { id: 20, name: "Free Park", short: "Free Park", type: "free-parking" },
  { id: 21, name: "Marigold Ave", short: "Marigold", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 22, name: "Chance", short: "Chance", type: "chance" },
  { id: 23, name: "Saffron Street", short: "Saffron", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 24, name: "Scarlet Close", short: "Scarlet", type: "property", group: "red", price: 240, rent: [20, 100, 300, 750, 925, 1100], houseCost: 150 },
  { id: 25, name: "Summit Rail", short: "Summit", type: "railroad", price: 200 },
  { id: 26, name: "Canopy Road", short: "Canopy", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 27, name: "Canopy Gardens", short: "Gardens", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 28, name: "Water Works", short: "Water", type: "utility", price: 150 },
  { id: 29, name: "Evergreen Place", short: "Evergreen", type: "property", group: "yellow", price: 280, rent: [24, 120, 360, 850, 1025, 1200], houseCost: 150 },
  { id: 30, name: "Caught!", short: "Caught", type: "go-to-jail" },
  { id: 31, name: "Monarch Drive", short: "Monarch", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 32, name: "Monarch Heights", short: "Heights", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 33, name: "Community Chest", short: "Chest", type: "community" },
  { id: 34, name: "Juniper Way", short: "Juniper", type: "property", group: "green", price: 320, rent: [28, 150, 450, 1000, 1200, 1400], houseCost: 200 },
  { id: 35, name: "Terminus Rail", short: "Terminus", type: "railroad", price: 200 },
  { id: 36, name: "Chance", short: "Chance", type: "chance" },
  { id: 37, name: "Obsidian Boulevard", short: "Obsidian", type: "property", group: "blue", price: 350, rent: [35, 175, 500, 1100, 1300, 1500], houseCost: 200 },
  { id: 38, name: "Luxury Tax", short: "Luxury", type: "tax", tax: 100 },
  { id: 39, name: "Obsidian Crown", short: "Crown", type: "property", group: "blue", price: 400, rent: [50, 200, 600, 1400, 1700, 2000], houseCost: 200 },
];

/** World Map — famous cities around the globe. */
export const BOARD_WORLD: readonly BoardSpace[] = [
  { id: 0, name: "World Start", short: "GO", type: "go" },
  { id: 1, name: "Tokyo", short: "Tokyo", type: "property", group: "brown", price: 60, rent: [2, 10, 30, 90, 160, 250], houseCost: 50 },
  { id: 2, name: "Community Chest", short: "Chest", type: "community" },
  { id: 3, name: "Seoul", short: "Seoul", type: "property", group: "brown", price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { id: 4, name: "Transit Tax", short: "Tax", type: "tax", tax: 200 },
  { id: 5, name: "Orient Express", short: "Orient", type: "railroad", price: 200 },
  { id: 6, name: "Shanghai", short: "Shanghai", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 7, name: "Chance", short: "Chance", type: "chance" },
  { id: 8, name: "Hong Kong", short: "HK", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 9, name: "Singapore", short: "SG", type: "property", group: "sky", price: 120, rent: [8, 40, 100, 300, 450, 600], houseCost: 50 },
  { id: 10, name: "Detention", short: "Jail", type: "jail" },
  { id: 11, name: "Dubai", short: "Dubai", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 12, name: "Power Grid", short: "Grid", type: "utility", price: 150 },
  { id: 13, name: "Abu Dhabi", short: "Abu Dhabi", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 14, name: "Riyadh", short: "Riyadh", type: "property", group: "pink", price: 160, rent: [12, 60, 180, 500, 700, 900], houseCost: 100 },
  { id: 15, name: "Trans-Siberian", short: "Siberian", type: "railroad", price: 200 },
  { id: 16, name: "Istanbul", short: "Istanbul", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 17, name: "Community Chest", short: "Chest", type: "community" },
  { id: 18, name: "Athens", short: "Athens", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 19, name: "Rome", short: "Rome", type: "property", group: "orange", price: 200, rent: [16, 80, 220, 600, 800, 1000], houseCost: 100 },
  { id: 20, name: "Free Park", short: "Free Park", type: "free-parking" },
  { id: 21, name: "Paris", short: "Paris", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 22, name: "Chance", short: "Chance", type: "chance" },
  { id: 23, name: "London", short: "London", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 24, name: "Edinburgh", short: "Edinburgh", type: "property", group: "red", price: 240, rent: [20, 100, 300, 750, 925, 1100], houseCost: 150 },
  { id: 25, name: "Eurostar", short: "Eurostar", type: "railroad", price: 200 },
  { id: 26, name: "New York", short: "NYC", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 27, name: "Chicago", short: "Chicago", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 28, name: "Water Works", short: "Water", type: "utility", price: 150 },
  { id: 29, name: "Los Angeles", short: "LA", type: "property", group: "yellow", price: 280, rent: [24, 120, 360, 850, 1025, 1200], houseCost: 150 },
  { id: 30, name: "Caught!", short: "Caught", type: "go-to-jail" },
  { id: 31, name: "Toronto", short: "Toronto", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 32, name: "Vancouver", short: "Vancouver", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 33, name: "Community Chest", short: "Chest", type: "community" },
  { id: 34, name: "Mexico City", short: "Mexico", type: "property", group: "green", price: 320, rent: [28, 150, 450, 1000, 1200, 1400], houseCost: 200 },
  { id: 35, name: "Pan-American", short: "Pan-Am", type: "railroad", price: 200 },
  { id: 36, name: "Chance", short: "Chance", type: "chance" },
  { id: 37, name: "São Paulo", short: "São Paulo", type: "property", group: "blue", price: 350, rent: [35, 175, 500, 1100, 1300, 1500], houseCost: 200 },
  { id: 38, name: "Luxury Tax", short: "Luxury", type: "tax", tax: 100 },
  { id: 39, name: "Rio de Janeiro", short: "Rio", type: "property", group: "blue", price: 400, rent: [50, 200, 600, 1400, 1700, 2000], houseCost: 200 },
];

/** Death Valley Map — harsh desert theme. */
export const BOARD_DEATH_VALLEY: readonly BoardSpace[] = [
  { id: 0, name: "Desert Gate", short: "GO", type: "go" },
  { id: 1, name: "Badwater Basin", short: "Badwater", type: "property", group: "brown", price: 60, rent: [2, 10, 30, 90, 160, 250], houseCost: 50 },
  { id: 2, name: "Community Chest", short: "Chest", type: "community" },
  { id: 3, name: "Furnace Creek", short: "Furnace", type: "property", group: "brown", price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { id: 4, name: "Heat Tax", short: "Tax", type: "tax", tax: 200 },
  { id: 5, name: "Rail Canyon", short: "Canyon", type: "railroad", price: 200 },
  { id: 6, name: "Mesquite Flat", short: "Mesquite", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 7, name: "Chance", short: "Chance", type: "chance" },
  { id: 8, name: "Zabriskie Point", short: "Zabriskie", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 9, name: "Dante's View", short: "Dante", type: "property", group: "sky", price: 120, rent: [8, 40, 100, 300, 450, 600], houseCost: 50 },
  { id: 10, name: "Detention", short: "Jail", type: "jail" },
  { id: 11, name: "Artist's Drive", short: "Artist", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 12, name: "Solar Grid", short: "Solar", type: "utility", price: 150 },
  { id: 13, name: "Golden Canyon", short: "Golden", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 14, name: "Natural Bridge", short: "Bridge", type: "property", group: "pink", price: 160, rent: [12, 60, 180, 500, 700, 900], houseCost: 100 },
  { id: 15, name: "Salt Creek", short: "Salt", type: "railroad", price: 200 },
  { id: 16, name: "Devil's Golf", short: "Golf", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 17, name: "Community Chest", short: "Chest", type: "community" },
  { id: 18, name: "Mosaic Canyon", short: "Mosaic", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 19, name: "Sidewinder", short: "Sidewinder", type: "property", group: "orange", price: 200, rent: [16, 80, 220, 600, 800, 1000], houseCost: 100 },
  { id: 20, name: "Free Park", short: "Free Park", type: "free-parking" },
  { id: 21, name: "Ubehebe Crater", short: "Ubehebe", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 22, name: "Chance", short: "Chance", type: "chance" },
  { id: 23, name: "Scotty's Castle", short: "Scotty", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 24, name: "Eureka Dunes", short: "Eureka", type: "property", group: "red", price: 240, rent: [20, 100, 300, 750, 925, 1100], houseCost: 150 },
  { id: 25, name: "Rail Junction", short: "Junction", type: "railroad", price: 200 },
  { id: 26, name: "Telescope Peak", short: "Telescope", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 27, name: "Panamint Springs", short: "Panamint", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 28, name: "Water Works", short: "Water", type: "utility", price: 150 },
  { id: 29, name: "Darwin Falls", short: "Darwin", type: "property", group: "yellow", price: 280, rent: [24, 120, 360, 850, 1025, 1200], houseCost: 150 },
  { id: 30, name: "Caught!", short: "Caught", type: "go-to-jail" },
  { id: 31, name: "Wildrose Peak", short: "Wildrose", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 32, name: "Charcoal Kilns", short: "Charcoal", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 33, name: "Community Chest", short: "Chest", type: "community" },
  { id: 34, name: "Keane Wonder", short: "Wonder", type: "property", group: "green", price: 320, rent: [28, 150, 450, 1000, 1200, 1400], houseCost: 200 },
  { id: 35, name: "Rail Terminal", short: "Terminal", type: "railroad", price: 200 },
  { id: 36, name: "Chance", short: "Chance", type: "chance" },
  { id: 37, name: "Rhyolite Ghost", short: "Rhyolite", type: "property", group: "blue", price: 350, rent: [35, 175, 500, 1100, 1300, 1500], houseCost: 200 },
  { id: 38, name: "Luxury Tax", short: "Luxury", type: "tax", tax: 100 },
  { id: 39, name: "Death Valley Crown", short: "Crown", type: "property", group: "blue", price: 400, rent: [50, 200, 600, 1400, 1700, 2000], houseCost: 200 },
];

/** Lucky Wheel Map — casino/fortune theme. */
export const BOARD_LUCKY_WHEEL: readonly BoardSpace[] = [
  { id: 0, name: "Jackpot Gate", short: "GO", type: "go" },
  { id: 1, name: "Penny Slots", short: "Penny", type: "property", group: "brown", price: 60, rent: [2, 10, 30, 90, 160, 250], houseCost: 50 },
  { id: 2, name: "Community Chest", short: "Chest", type: "community" },
  { id: 3, name: "Nickel Slots", short: "Nickel", type: "property", group: "brown", price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { id: 4, name: "House Cut", short: "Cut", type: "tax", tax: 200 },
  { id: 5, name: "Money Train", short: "Train", type: "railroad", price: 200 },
  { id: 6, name: "Quarter Slots", short: "Quarter", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 7, name: "Chance", short: "Chance", type: "chance" },
  { id: 8, name: "Dollar Slots", short: "Dollar", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 9, name: "High Limit", short: "High", type: "property", group: "sky", price: 120, rent: [8, 40, 100, 300, 450, 600], houseCost: 50 },
  { id: 10, name: "Detention", short: "Jail", type: "jail" },
  { id: 11, name: "Blackjack", short: "BJ", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 12, name: "Power Grid", short: "Grid", type: "utility", price: 150 },
  { id: 13, name: "Roulette", short: "Roulette", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 14, name: "Craps Table", short: "Craps", type: "property", group: "pink", price: 160, rent: [12, 60, 180, 500, 700, 900], houseCost: 100 },
  { id: 15, name: "Lucky Express", short: "Express", type: "railroad", price: 200 },
  { id: 16, name: "Poker Room", short: "Poker", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 17, name: "Community Chest", short: "Chest", type: "community" },
  { id: 18, name: "Baccarat", short: "Baccarat", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 19, name: "VIP Lounge", short: "VIP", type: "property", group: "orange", price: 200, rent: [16, 80, 220, 600, 800, 1000], houseCost: 100 },
  { id: 20, name: "Free Park", short: "Free Park", type: "free-parking" },
  { id: 21, name: "Progressive", short: "Progress", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 22, name: "Chance", short: "Chance", type: "chance" },
  { id: 23, name: "Mega Jackpot", short: "Mega", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 24, name: "Royal Flush", short: "Flush", type: "property", group: "red", price: 240, rent: [20, 100, 300, 750, 925, 1100], houseCost: 150 },
  { id: 25, name: "Gold Rail", short: "Gold", type: "railroad", price: 200 },
  { id: 26, name: "Diamond Slots", short: "Diamond", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 27, name: "Platinum Play", short: "Platinum", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 28, name: "Water Works", short: "Water", type: "utility", price: 150 },
  { id: 29, name: "High Roller", short: "Roller", type: "property", group: "yellow", price: 280, rent: [24, 120, 360, 850, 1025, 1200], houseCost: 150 },
  { id: 30, name: "Caught!", short: "Caught", type: "go-to-jail" },
  { id: 31, name: "Private Suite", short: "Suite", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 32, name: "Whale Room", short: "Whale", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 33, name: "Community Chest", short: "Chest", type: "community" },
  { id: 34, name: "Fortune Wheel", short: "Wheel", type: "property", group: "green", price: 320, rent: [28, 150, 450, 1000, 1200, 1400], houseCost: 200 },
  { id: 35, name: "Diamond Rail", short: "Diamond", type: "railroad", price: 200 },
  { id: 36, name: "Chance", short: "Chance", type: "chance" },
  { id: 37, name: "Millionaire Row", short: "Million", type: "property", group: "blue", price: 350, rent: [35, 175, 500, 1100, 1300, 1500], houseCost: 200 },
  { id: 38, name: "Luxury Tax", short: "Luxury", type: "tax", tax: 100 },
  { id: 39, name: "Billionaire Crown", short: "Crown", type: "property", group: "blue", price: 400, rent: [50, 200, 600, 1400, 1700, 2000], houseCost: 200 },
];

/** World Wonders Map — ancient and modern wonders. */
export const BOARD_WORLD_WONDERS: readonly BoardSpace[] = [
  { id: 0, name: "Wonder Gate", short: "GO", type: "go" },
  { id: 1, name: "Pyramids", short: "Pyramids", type: "property", group: "brown", price: 60, rent: [2, 10, 30, 90, 160, 250], houseCost: 50 },
  { id: 2, name: "Community Chest", short: "Chest", type: "community" },
  { id: 3, name: "Petra", short: "Petra", type: "property", group: "brown", price: 60, rent: [4, 20, 60, 180, 320, 450], houseCost: 50 },
  { id: 4, name: "Excavation Tax", short: "Tax", type: "tax", tax: 200 },
  { id: 5, name: "Silk Road", short: "Silk", type: "railroad", price: 200 },
  { id: 6, name: "Colosseum", short: "Colosseum", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 7, name: "Chance", short: "Chance", type: "chance" },
  { id: 8, name: "Chichen Itza", short: "Chichen", type: "property", group: "sky", price: 100, rent: [6, 30, 90, 270, 400, 550], houseCost: 50 },
  { id: 9, name: "Machu Picchu", short: "Machu", type: "property", group: "sky", price: 120, rent: [8, 40, 100, 300, 450, 600], houseCost: 50 },
  { id: 10, name: "Detention", short: "Jail", type: "jail" },
  { id: 11, name: "Taj Mahal", short: "Taj", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 12, name: "Power Grid", short: "Grid", type: "utility", price: 150 },
  { id: 13, name: "Christ Redeemer", short: "Redeemer", type: "property", group: "pink", price: 140, rent: [10, 50, 150, 450, 625, 750], houseCost: 100 },
  { id: 14, name: "Great Wall", short: "Wall", type: "property", group: "pink", price: 160, rent: [12, 60, 180, 500, 700, 900], houseCost: 100 },
  { id: 15, name: "Orient Express", short: "Orient", type: "railroad", price: 200 },
  { id: 16, name: "Angkor Wat", short: "Angkor", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 17, name: "Community Chest", short: "Chest", type: "community" },
  { id: 18, name: "Stonehenge", short: "Stonehenge", type: "property", group: "orange", price: 180, rent: [14, 70, 200, 550, 750, 950], houseCost: 100 },
  { id: 19, name: "Moai Statues", short: "Moai", type: "property", group: "orange", price: 200, rent: [16, 80, 220, 600, 800, 1000], houseCost: 100 },
  { id: 20, name: "Free Park", short: "Free Park", type: "free-parking" },
  { id: 21, name: "Easter Island", short: "Easter", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 22, name: "Chance", short: "Chance", type: "chance" },
  { id: 23, name: "Acropolis", short: "Acropolis", type: "property", group: "red", price: 220, rent: [18, 90, 250, 700, 875, 1050], houseCost: 150 },
  { id: 24, name: "Hagia Sophia", short: "Hagia", type: "property", group: "red", price: 240, rent: [20, 100, 300, 750, 925, 1100], houseCost: 150 },
  { id: 25, name: "Trans-Siberian", short: "Siberian", type: "railroad", price: 200 },
  { id: 26, name: "Borobudur", short: "Borobudur", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 27, name: "Borobudur", short: "Borobudur", type: "property", group: "yellow", price: 260, rent: [22, 110, 330, 800, 975, 1150], houseCost: 150 },
  { id: 28, name: "Water Works", short: "Water", type: "utility", price: 150 },
  { id: 29, name: "Lalibela", short: "Lalibela", type: "property", group: "yellow", price: 280, rent: [24, 120, 360, 850, 1025, 1200], houseCost: 150 },
  { id: 30, name: "Caught!", short: "Caught", type: "go-to-jail" },
  { id: 31, name: "Teotihuacan", short: "Teo", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 32, name: "Cahokia Mounds", short: "Cahokia", type: "property", group: "green", price: 300, rent: [26, 130, 390, 900, 1100, 1275], houseCost: 200 },
  { id: 33, name: "Community Chest", short: "Chest", type: "community" },
  { id: 34, name: "Tikal", short: "Tikal", type: "property", group: "green", price: 320, rent: [28, 150, 450, 1000, 1200, 1400], houseCost: 200 },
  { id: 35, name: "Pan-American", short: "Pan-Am", type: "railroad", price: 200 },
  { id: 36, name: "Chance", short: "Chance", type: "chance" },
  { id: 37, name: "Golden Gate", short: "GG", type: "property", group: "blue", price: 350, rent: [35, 175, 500, 1100, 1300, 1500], houseCost: 200 },
  { id: 38, name: "Luxury Tax", short: "Luxury", type: "tax", tax: 100 },
  { id: 39, name: "Statue of Liberty", short: "Liberty", type: "property", group: "blue", price: 400, rent: [50, 200, 600, 1400, 1700, 2000], houseCost: 200 },
];

/** Default board (backward compatibility). */
export const BOARD = BOARD_CLASSIC;

export const BOARD_MAPS = {
  classic: BOARD_CLASSIC,
  world: BOARD_WORLD,
  "death-valley": BOARD_DEATH_VALLEY,
  "lucky-wheel": BOARD_LUCKY_WHEEL,
  "world-wonders": BOARD_WORLD_WONDERS,
} as const;

export type BoardMapKey = keyof typeof BOARD_MAPS;

export function getBoard(map: BoardMapKey): readonly BoardSpace[] {
  return BOARD_MAPS[map];
}

export const GROUP_COLORS: Record<ColorGroup, { bg: string; stripe: string; text: string; label: string }> = {
  brown: { bg: "#7c4a2d", stripe: "#a86a45", text: "#fff8f2", label: "Brown" },
  sky: { bg: "#0ea5e9", stripe: "#38bdf8", text: "#e8f7ff", label: "Sky" },
  pink: { bg: "#db2777", stripe: "#f472b6", text: "#fff0f7", label: "Pink" },
  orange: { bg: "#ea580c", stripe: "#fb923c", text: "#fff6ec", label: "Orange" },
  red: { bg: "#dc2626", stripe: "#f87171", text: "#fff1f1", label: "Red" },
  yellow: { bg: "#eab308", stripe: "#facc15", text: "#211a02", label: "Yellow" },
  green: { bg: "#16a34a", stripe: "#4ade80", text: "#effff4", label: "Green" },
  blue: { bg: "#2563eb", stripe: "#60a5fa", text: "#eef4ff", label: "Blue" },
};

export function spaceAt(board: readonly BoardSpace[], position: number): BoardSpace {
  return board[((position % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE];
}

export function groupSpaces(board: readonly BoardSpace[], group: ColorGroup): BoardSpace[] {
  return board.filter((space) => space.group === group);
}

export function isOwnable(space: BoardSpace): boolean {
  return space.type === "property" || space.type === "railroad" || space.type === "utility";
}

/** Grid placement for the square board (11x11). */
export function tileGridPosition(id: number): { row: number; col: number } {
  if (id <= 10) return { row: 11, col: 11 - id };
  if (id <= 20) return { row: 11 - (id - 10), col: 1 };
  if (id <= 30) return { row: 1, col: 1 + (id - 20) };
  return { row: 1 + (id - 30), col: 11 };
}

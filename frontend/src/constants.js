export const ENTITY_TYPES = [
  { id: "individual", label: "Individual Commuter / Volunteer" },
  { id: "old_age_home", label: "Old Age Home" },
  { id: "orphanage", label: "Orphanage / Children's Home" },
  { id: "govt_school", label: "Government School" },
  { id: "ngo", label: "NGO / Relief Collective" },
  { id: "shelter", label: "Night Shelter / Rain Basera" },
  { id: "animal_welfare", label: "Animal Welfare / Rescue Group" },
  { id: "community_kitchen", label: "Community Kitchen / Hostel" },
];

export const ENTITY_LABEL_MAP = Object.fromEntries(
  ENTITY_TYPES.map((t) => [t.id, t.label])
);

export const RELIEF_CATEGORIES = [
  { id: "winter_clothes", label: "Winter Clothes (Sweaters, Jackets, T-Shirts, Thermals)" },
  { id: "blankets", label: "Blankets & Quilts" },
  { id: "bedding", label: "Bedding & Shelter Mats" },
  { id: "food", label: "Hot Meals & Dry Rations" },
  { id: "medical", label: "Winter Medical & Pet Care" },
];

export const ITEM_PRESETS_BY_CATEGORY = {
  winter_clothes: [
    "Wool Sweaters",
    "Winter Jackets",
    "Hoodies",
    "Thermal Sets",
    "T-Shirts",
    "Woolen Caps & Socks",
    "Warm Shawls",
  ],
  blankets: ["Fleece Blankets", "Heavy Quilts", "Sleeping Bags"],
  bedding: ["Foam Mattresses", "Waterproof Tarpaulins", "Sleeping Mats"],
  food: ["Hot Meal Boxes", "Warm Milk & Porridge", "Dry Ration Kits"],
  medical: ["First-Aid Kits", "Pet Winter Care Packs", "Instant Heat Packs"],
};

export const ANIMAL_SPECIES = [
  "Dog",
  "Cat",
  "Puppy / Kitten",
  "Cow / Calf",
  "Goat",
  "Bird",
  "Other Street Animal",
];

export const LOCATION_PRESETS = [
  { label: "Jaipur — Old Age Home / Malviya Nagar", lat: 26.929, lng: 75.819 },
  { label: "Jaipur — Bapu Nagar / Ashray Orphanage", lat: 26.9245, lng: 75.8095 },
  { label: "Jaipur — Govt School / Central", lat: 26.9185, lng: 75.7985 },
  { label: "Jaipur — MI Road / Station", lat: 26.914, lng: 75.789 },
  { label: "New Delhi — Connaught Place", lat: 28.6315, lng: 77.2167 },
  { label: "Bengaluru — MG Road", lat: 12.9756, lng: 77.6066 },
];

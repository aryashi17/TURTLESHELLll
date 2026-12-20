export const ENTITY_TYPES = [
  { id: "individual", label: "Individual" },
  { id: "volunteer", label: "Volunteer" },
  { id: "community", label: "Community" },
  { id: "orphanage", label: "Orphanage" },
  { id: "old_age_home", label: "Old Age Home" },
  { id: "govt_school", label: "School / Institute / College" },
  { id: "ngo", label: "NGO / Shelter" },
  { id: "animal_welfare", label: "Animal Welfare / Rescue Group" },
  { id: "admin", label: "Admin" },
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

export const CATEGORIES = RELIEF_CATEGORIES.map((c) => c.id);

export const AGE_GROUPS = [
  "All Ages",
  "Infants & Toddlers (0-3)",
  "Children (4-12)",
  "Youth & Adults (13-59)",
  "Elderly (60+)",
  "Street Animals",
];

export const CONDITIONS = [
  "New / Unused",
  "Gently Used (Clean)",
  "Warm & Intact",
  "Sealed / Packaged",
];

export const LOCATION_PRESETS = [
  { label: "Jaipur — Old Age Home / Malviya Nagar", lat: 26.929, lng: 75.819 },
  { label: "Jaipur — Bapu Nagar / Ashray Orphanage", lat: 26.9245, lng: 75.8095 },
  { label: "Jaipur — Govt School / Central", lat: 26.9185, lng: 75.7985 },
  { label: "Jaipur — MI Road / Station", lat: 26.914, lng: 75.789 },
  { label: "New Delhi — Connaught Place", lat: 28.6315, lng: 77.2167 },
  { label: "Bengaluru — MG Road", lat: 12.9756, lng: 77.6066 },
];

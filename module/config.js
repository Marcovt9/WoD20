/**
 * WARNING: Remember, if you change anything in this file, it will get overwritten when the system updates. 
 * So make a backup of any changes, and re-apply them afterwards.
 */

// Namespace Configuration Values
export const MTA = {};

const path = 'systems/WoD20/icons/placeholders/';

/**
 * The paths to the individual placeholder icons
 * for each item type within the system.
 * Feel free to modify, but add the corresponding
 * icon in the placeholder path.
 * Note: There is a bug in Firefox with svg icons which
 * have an explicity width and height.
*/
MTA.placeholders = new Map([
  ["relationship", path + 'Relationship.svg'],
  ["service", path + 'Service.svg'],
  ["container", path + 'Container.svg'],
  ["merit", path + 'Merit.svg'],
  ["firearm", path + 'Firearm.svg'],
  ["melee", path + 'Melee.svg'],
  ["unarmed", path + 'Unarmed.svg'],
  ["thrown", path + 'Thrown.svg'],
  ["equipment", path + 'Equipment.svg'],
  ["armor", path + 'Armor.svg'],
  ["ammo", path + 'Ammo.svg'],
  ["rite", path + 'Rite.svg'],
  ["discipline_power", path + 'DisciplinePower.svg'],
  ["vehicle", path + 'Vehicle.svg'],
  ["formAbility", path + 'Manifestation.svg'],
  ["form", 'systems/WoD20/icons/forms/Gauru.svg'],
]);

/**
 * The trait maximum for attribute & skill buffs.
 * if the trait has a higher base value on the sheet,
 * that value is used instead.
 * Change it freely.
*/
MTA.traitMaximum = 100; // The absolute trait buff maximum (though it could be infinite in theory...)
MTA.traitMaximumLower = 5; // The maximum used for buffs without the checkbox, only used for attributes&skills, not derived traits

/**
 * The list of supported character types.
 * Any value added to this list will fall back to the Mortal sheet.
 * @type {Array[]}
 */
MTA.characterTypes = {
  "Mortal": "Mortal",
  "Vampire": "Vampire",
  "Scion": "Scion"
};

/**
 * The list of supported ephemeral entity types.
 * Any value added to this list will fall back to the ??? sheet.
 * @type {Array[]}
 */

MTA.all_traits = {
  attributes: {
    name: "MTA.Attributes",
    list: [
      "attributes_physical",
      "attributes_social",
      "attributes_mental"
    ]
  },

  // Scion / CofD
  skills_scion: {
    name: "MTA.Skills",
    list: [
      "skills_scion_1",
      "skills_scion_2",
      "skills_scion_3"
    ]
  },

  // Vampiro V20
  skills_vampire: {
    name: "MTA.Abilities",
    list: [
      "talents",
      "skills",
      "knowledges"
    ]
  },

  traits: {
    name: "MTA.Traits",
    list: [
      "derivedTraits"
    ]
  },
  scion_traits: {
    name: "MTA.Scion_traits",
    list: [
      "epic_attributes"
    ]
  },
  vampire_traits: {
    name: "MTA.Vampire_traits",
    list: [
      "vampire_traits",
      "disciplines_common",
      "disciplines_unique"
    ]
  }
};



/**
 * The set of Attributes used within the system.
 * While new attributes can freely be added, removal is not advised (as some are used for derived traits).
 * @type {Object}
 */
MTA.attributes_physical = {
    "strength": "MTA.Strength",
    "dexterity": "MTA.Dexterity",
    "stamina": "MTA.Stamina"
  };
MTA.attributes_social = {
    "charisma": "MTA.Charisma",
    "manipulation": "MTA.Manipulation",
    "appearance": "MTA.Appearance"
  };
MTA.attributes_mental = {
    "perception": "MTA.Perception",
    "intelligence": "MTA.Intelligence",
    "wits": "MTA.Wits"
  };

/**
 * The set of Skills used within the system.
 * While new skills can freely be added, removal is not advised (as some are used for derived traits).
 * @type {Object}
 */
MTA.skills_scion_1 = {
    "academics": "MTA.Academics",
    "animalKen": "MTA.AnimalKen",
    "art_1": "MTA.Art",
    "art_2": "MTA.Art",
    "athletics": "MTA.Athletics",
    "awareness": "MTA.Awareness",
    "brawl": "MTA.Brawl", 
    "command": "MTA.Command",
    "control_1": "MTA.Control",
    "control_2": "MTA.Control"
  };
  
MTA.skills_scion_2 = {
    "craft_1": "MTA.Craft",
    "craft_2": "MTA.Craft",
    "craft_3": "MTA.Craft",
    "empathy": "MTA.Empathy",
    "fortitude": "MTA.Fortitude",
    "integrity": "MTA.Integrity",
    "investigation": "MTA.Investigation",
    "larceny": "MTA.Larceny", 
    "marksmanship": "MTA.Marksmanship",
    "medicine": "MTA.Medicine"
  };
MTA.skills_scion_3 = {
    "melee": "MTA.Melee",
    "occult": "MTA.Occult",
    "politics": "MTA.Politics",
    "presence": "MTA.Presence",
    "science_1": "MTA.Science",
    "science_2": "MTA.Science",
    "science_3": "MTA.Science",
    "stealth": "MTA.Stealth", 
    "survival": "MTA.Survival",
    "thrown": "MTA.Thrown"
  };


MTA.abilities = {
  talents: {
    "alertness": "MTA.Alertness",
    "athletics": "MTA.Athletics",
    "awareness": "MTA.Awareness",
    "brawl": "MTA.Brawl",
    "empathy": "MTA.Empathy",
    "expression": "MTA.Expression",
    "intimidation": "MTA.Intimidation",
    "leadership": "MTA.Leadership",
    "legerdemain": "MTA.Legerdemain",
    "streetwise": "MTA.Streetwise",
    "subterfuge": "MTA.Subterfuge"
  },
  skills: {
    "animal_ken": "MTA.AnimalKen",
    "archery": "MTA.Archery",
    "commerce": "MTA.Commerce",
    "crafts": "MTA.Crafts",
    "drive": "MTA.Drive",
    "etiquette": "MTA.Etiquette",
    "firearms": "MTA.Firearms",
    "larceny": "MTA.Larceny",
    "melee": "MTA.Melee",
    "performance": "MTA.Performance",
    "ride": "MTA.Ride",
    "stealth": "MTA.Stealth",
    "survival": "MTA.Survival"
  },
  knowledges: {
    "academics": "MTA.Academics",
    "computer": "MTA.Computer",
    "enigmas": "MTA.Enigmas",
    "finance": "MTA.Finance",
    "hearth_wisdom": "MTA.HearthWisdom",
    "investigation": "MTA.Investigation",
    "law": "MTA.Law",
    "medicine": "MTA.Medicine",
    "occult": "MTA.Occult",
    "politics": "MTA.Politics",
    "science": "MTA.Science",
    "seneschal": "MTA.Seneschal",
    "technology": "MTA.Technology",
    "theology": "MTA.Theology"
  }
};

/**
 * The set of Derived Traits used within the system.
 * Do not modify.
 * @type {Object}
 */
MTA.derivedTraits = {
  "speed": "MTA.Speed",
  "armor": "MTA.Armor",
  "initiativeMod": "MTA.Initiative",
  "ballistic": "MTA.BallisticArmor",
  "perception": "MTA.Perception",
  "health": "MTA.Health"
}

/**
 * The list of firearm ammunition.
 * Can freely be modified.
 * @type {Array[]}
 */
MTA.cartridges = ["9mm", ".38 Special", ".44 Magnum", ".45 ACP", "30.06", "5.56mm", "7.62mm", "12-gauge", "Arrow", "Bolt", "Fuel Canister"];

/**
 * A list of item types that only normal characters use, to make sure that other characters can't use them.
 */
MTA.characterItemTypes = [
 "rite", "discipline_power", "form", "formAbility"
]

/**
 * The set of colours used as the border around portraits in the 
 * actor directory, when the user is the GM, or the character type
 * is set to visible on the character sheet.
 * @type {Object}
 */
MTA.typeColors = {
  unknown: "DimGray", 
  Mortal: "White",
  Vampire: "Crimson",
  Scion: "Gold",
};

/**
 * The list of supported melee weapon types.
 * Values added here will fall back to using Strength + Weaponry as
 * the associated dice pool for rolling.
 * @type {Array[]}
 */
MTA.meleeTypes = ["Melee", "Unarmed", "Thrown"];

/* -------------------------------------------- */
/*          Scion                               */
/* -------------------------------------------- */



/* -------------------------------------------- */
/*          Vampire                             */
/* -------------------------------------------- */

MTA.generation_levels = {
  13: { vitae_per_turn: 1, max_vitae: 10 },
  12: { vitae_per_turn: 1, max_vitae: 11 },
  11: { vitae_per_turn: 1, max_vitae: 12 },
  10: { vitae_per_turn: 1, max_vitae: 13 },
  9:  { vitae_per_turn: 2, max_vitae: 14 },
  8:  { vitae_per_turn: 3, max_vitae: 15 },
  7:  { vitae_per_turn: 4, max_vitae: 20 },
  6:  { vitae_per_turn: 5, max_vitae: 30 },
  5:  { vitae_per_turn: 6, max_vitae: 40 },
  4:  { vitae_per_turn: 7, max_vitae: 50 }
};
MTA.actionTypes = ["Instant", "Reflexive", "Contested vs", "Contested (refl. resist.) vs", "Extended"];
MTA.rite_withstandTypes = ["Resisted by", "Contested by"];


/**
 * The set of Vampire disciplines.
 * The separation into common and unique is purely for display purposes (and not even correct).
 * Can freely be modified.
 * @type {Object}
 */
MTA.disciplines_common = {
  "animalism": "MTA.DisciplineAnimalism",
  "auspex": "MTA.DisciplineAuspex",
  "celerity": "MTA.DisciplineCelerity",
  "dominate": "MTA.DisciplineDominate",
  "fortitude": "MTA.DisciplineFortitude",
  "obfuscate": "MTA.DisciplineObfuscate",
  "potence": "MTA.DisciplinePotence",
  "presence": "MTA.DisciplinePresence",
};

MTA.disciplines_unique = {
  "abombwe": "MTA.DisciplineAbombwe",
  "bardo": "MTA.DisciplineBardo",
  "chimerstry": "MTA.DisciplineChimerstry",
  "daimonion": "MTA.DisciplineDaimonion",
  "dementation": "MTA.DisciplineDementation",
  "flight": "MTA.DisciplineFlight",
  "melpominee": "MTA.DisciplineMelpominee",
  "mortis": "MTA.DisciplineMortis",
  "mytherceria": "MTA.DisciplineMytherceria",
  "necromancy": "MTA.DisciplineNecromancy",
  "obtenebration": "MTA.DisciplineObtenebration",
  "ogham": "MTA.DisciplineOgham",
  "protean": "MTA.DisciplineProtean",
  "quietus_sorcerer": "MTA.DisciplineQuietusSorcerer",
  "quietus_vizier": "MTA.DisciplineQuietusVizier",
  "quietus_warrior": "MTA.DisciplineQuietusWarrior",
  "sanguinus": "MTA.DisciplineSanguinus",
  "serpentis": "MTA.DisciplineSerpentis",
  "spiritus": "MTA.DisciplineSpiritus",
  "temporis": "MTA.DisciplineTemporis",
  "thaumaturgy": "MTA.DisciplineThaumaturgy",
  "thanatosis": "MTA.DisciplineThanatosis",
  "valeren_healer": "MTA.DisciplineValerenHealer",
  "valeren_warrior": "MTA.DisciplineValerenWarrior",
  "valeren_watcher": "MTA.DisciplineValerenWatcher",
  "vicissitude": "MTA.DisciplineVicissitude",
  "visceratika": "MTA.DisciplineVisceratika",
};

/**
 * The set of rollable Vampire traits used within the system.
 * Do not modify.
 * @type {Object}
 */
 MTA.vampire_traits = {
  "generation": "MTA.Generation",
  "humanity": "MTA.Humanity"
}

MTA.clans = [
  "MTA.Assamite",
  "MTA.Brujah",
  "MTA.Setite",
  "MTA.Gangrel",
  "MTA.Cappadocian",
  "MTA.Lasombra",
  "MTA.Malkavian",
  "MTA.Nosferatu",
  "MTA.Ravnos",
  "MTA.Toreador",
  "MTA.Tremere",
  "MTA.Tzimisce",
  "MTA.Salubri",
  "MTA.Ventrue",
  "MTA.Baali",
  "MTA.BloodBrother",
  "MTA.ChildrenOfOsiris",
  "MTA.DaughterOfCacophony",
  "MTA.Gargoyle",
  "MTA.Kiasyd",
  "MTA.Nagaraja"
];

MTA.bloodlines = {
  "MTA.Assamite": [
    "MTA.AssamiteSorcerer",
    "MTA.AssamiteVizier",
    "MTA.AssamiteWarrior"
  ],
  "MTA.Brujah": [
    "MTA.Gersakkun",
    "MTA.Hanibal",
    "MTA.Losario",
    "MTA.Menelaos",
    "MTA.TrueBrujah"
  ],
  "MTA.Setite": [
    "MTA.Maatkare",
    "MTA.Nakhthorheb",
    "MTA.Nefertiti",
    "MTA.Seterpenre"
  ],
  "MTA.Gangrel": [
    "MTA.Ahrimane",
    "MTA.Anda",
    "MTA.Angutik-Ingigakk",
    "MTA.Enkidu",
    "MTA.Lhiannan",
    "MTA.Maharbaal",
    "MTA.Matasuntha",
    "MTA.Noiad"
  ],
  "MTA.Cappadocian": [
    "MTA.Giovanni",
    "MTA.Dunsirn",
    "MTA.Pisanob",
    "MTA.Puttanesca",
    "MTA.Rosselini",
    "MTA.Impundulu",
    "MTA.Lamia",
    "MTA.Samedi"
  ],
  "MTA.Lasombra": [
    "MTA.Boukephos",
    "MTA.Montano",
    "MTA.Sybil",
    "MTA.Tubalcain"
  ],
  "MTA.Malkavian": [
    "MTA.Landiel",
    "MTA.PlagueBride",
    "MTA.Lerterimas",
    "MTA.Nissiku"
  ],
  "MTA.Nosferatu": [
    "MTA.Angiwari",
    "MTA.Alexius",
    "MTA.Gutka",
    "MTA.Trajan"
  ],
  "MTA.Ravnos": [
    "MTA.Brahmin",
    "MTA.Kshatriya",
    "MTA.Vaisyas"
  ],
  "MTA.Toreador": [
    "MTA.Alexandria",
    "MTA.Helena",
    "MTA.Iountius",
    "MTA.Michael"
  ],
  "MTA.Tremere": [
    "MTA.HouseHashem",
    "MTA.HouseRodolfo",
    "MTA.HornedSociety",
    "MTA.AurumForum"
  ],
  "MTA.Tzimisce": [
    "MTA.Demdemeh",
    "MTA.Dracon",
    "MTA.Triglav",
    "MTA.Yorak"
  ],
  "MTA.Salubri": [
    "MTA.SalubriHealer",
    "MTA.SalubriWarrior",
    "MTA.SalubriWatcher"
  ],
  "MTA.Ventrue": [
    "MTA.Alexander",
    "MTA.Antonius",
    "MTA.ArtemisOrthia",
    "MTA.Tinia",
    "MTA.Danava"
  ]
};

/**
 * The set of rollable Scion traits used within the system.
 * Do not modify.
 * @type {Object}
 */
MTA.scion_traits = {
 "legend": "MTA.Legend",
 "legend_points": "MTA.LegendPoints"
}

MTA.combat_traits = {
  "dodge_dv" : "MTA.DodgeDV",
  "parry_dv" : "MTA.ParryDV",
  "dv_penalty": "MTA.DVPenalty",
  "soak_bashing": "MTA.SoakBashing",
  "soak_lethal": "MTA.SoakLethal",
  "soak_agg": "MTA.SoakAggravated"
}

MTA.epic_attributes = {
  "epic_strength": "MTA.EpicStrength",
  "epic_charisma": "MTA.EpicCharisma",
  "epic_perception": "MTA.EpicPerception",
  "epic_dexterity": "MTA.EpicDexterity",
  "epic_manipulation": "MTA.EpicManipulation",
  "epic_intelligence": "MTA.EpicIntelligence",
  "epic_stamina": "MTA.EpicStamina",
  "epic_appearance": "MTA.EpicAppearance",
  "epic_wits": "MTA.EpicWits"
}
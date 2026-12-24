export const GLOBAL_UNIQUE_COVERAGE = "Grandmasters / 2nd Anniversary";

export const UNIQUE_PROFILE_COVERAGE = {
  "gm-late": GLOBAL_UNIQUE_COVERAGE,
  "gm-summer": GLOBAL_UNIQUE_COVERAGE,
  "unity-late": GLOBAL_UNIQUE_COVERAGE,
  "gl-late": GLOBAL_UNIQUE_COVERAGE,
  "gl-summer": GLOBAL_UNIQUE_COVERAGE,
};

export const GLOBAL_UNIQUE_CONTEXT = {
  bond: 100,
  deckTypes: 5,
  fans: 200000,
  matchingSkills: 3,
  currentEnergy: 50,
  maxEnergy: 100,
  totalBond: 450,
  supportsOnTraining: 1,
  friendshipTrainings: 5,
};

const SUPPORTED_SPECIAL_TYPES = new Set([
  101, 102, 103, 104, 106, 107, 108, 109, 110, 111, 114, 115,
]);

// Raw types whose value Euophrys already carries in a flattened card field, so
// reading the raw effect again would double count. Types 9-13 land in
// `starting_stats` and type 14 in `sb`, both of which the run and deck
// projections score.
const FLATTENED_TRAINING_TYPES = new Set([
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 19, 30, 32,
]);

const SILENTLY_IGNORED_TYPES = new Set([15]);

// Effect types that never reach the training-output formula. These describe
// what the metric does not cover rather than a defect in the number, so they
// are reported as scope notes and never raise the model-confidence flag.
//
// Types 9-13 are deliberately absent: Euophrys flattens unique-granted initial
// stats into `starting_stats`, which the run and deck projections already
// score, so there is nothing missing to disclose.
const OUTSIDE_METRIC_TYPES = new Map([
  [18, "hint-rate value from the unique is outside the training-output metric"],
  [25, "energy-gain value from the unique is outside the current action-economy model"],
  [
    26,
    "event-effect-size value from the unique is outside the per-click metric; the run projection scores it through the card's event-effect size",
  ],
  [27, "failure-rate value from the unique is outside the current risk model"],
  [28, "energy-cost value from the unique is outside the current action-economy model"],
  [31, "Wit energy-recovery value from the unique is outside the current action-economy model"],
  [105, "deck-composition initial stats are outside the training-output metric"],
  [112, "failure-protection value is outside the current training-output model"],
]);

// Uniques whose modelled value is read off a pinned `GLOBAL_UNIQUE_CONTEXT`
// assumption. These do reach the formula, so the number moves when the
// assumption does.
const CONTEXT_PINNED_TYPES = new Map([
  [103, { key: "deckTypes", label: (value) => `a deck spread of ${value} types` }],
  [
    104,
    {
      key: "fans",
      label: (value) => `${Math.round(value).toLocaleString("en-US")} fans`,
      // The run projection ramps fans from zero across the career, so the
      // figure quoted there is an endpoint rather than a constant.
      ramps: true,
    },
  ],
  [
    106,
    {
      key: "friendshipTrainings",
      label: (value) => `${value} friendship trainings`,
    },
  ],
  [
    110,
    {
      key: "supportsOnTraining",
      label: (value) => `${value} supports on the training`,
    },
  ],
  [
    114,
    { key: "currentEnergy", label: (value) => `${value} current energy` },
  ],
  [
    116,
    {
      key: "matchingSkills",
      label: (value) => `${value} learned skills of the type this unique counts`,
    },
  ],
]);

const CONTEXT_PINNED_FIELDS = {
  highlander_training: 103,
  fan_bonus: 104,
  fs_ramp: 106,
  crowd_bonus: 110,
};

// How much of a card's unique the formula actually received.
//
// There is no "mostly modelled" tier, and deliberately so. The supported and
// flattened type sets already cover the ordinary vocabulary — flat training,
// motivation, friendship, stat and specialty bonuses — so an effect that falls
// outside them is not an ordinary effect the card has too many of. New type
// ids exist because the old ones could not express the mechanic. Weighing one
// against the card's other effects would credit it for having a mundane rider
// beside the effect that defines it.
export const MODEL_CONFIDENCE = {
  MODELLED: "modelled",
  ASSUMED: "assumed",
  MISSING: "missing",
};

// Euophrys flattens a handful of context-dependent uniques into dedicated card
// fields instead of leaving them in the raw effect list. Each field has a raw
// effect type that models the same mechanic, so the flattened value is only a
// fallback for cards whose raw metadata never declared that effect.
const FLATTENED_FIELD_EQUIVALENT_TYPES = {
  crowd_bonus: 110,
  highlander_training: 103,
  fan_bonus: 104,
  fs_ramp: 106,
};

const FAN_BONUS_PER_POINT = 10000;
const FAN_BONUS_MAX_POINTS = 20;

const TYPE_101_SUPPORTED_BONUSES = new Set([1, 2, 3, 4, 5, 6, 7, 8, 19, 30, 41]);
const TYPE_101_STAT_INDEX = new Map([
  [3, 0],
  [4, 1],
  [5, 2],
  [6, 3],
  [7, 4],
  [30, 5],
]);
const TYPE_101_OUTSIDE_BONUSES = new Map([
  [31, "Wit energy recovery from the bond-gated unique is outside the current action-economy model"],
]);

// Euophrys bakes fixed stand-ins for these uniques into ordinary card fields.
// Type 115 gives every support in the deck starting bond, and arrives as a
// lump sum on the card that owns it. Type 116 scales with learned skills, and
// arrives as a flat stat bonus at index `bonus type - 3`, which puts Training
// Effectiveness (bonus type 8) in the skill-point slot.
const TYPE_115_BAKED_BOND = 30;
const TYPE_116_BAKED_STAT = 3;

const STARTING_BOND_BONUS = 14;

function isSkillCountBonusModeled(bonusType) {
  return bonusType >= 3 && bonusType <= 8;
}

function n(value, fallback = 0) {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
}

function allEffects(card) {
  return Array.isArray(card?.special_uniques) ? card.special_uniques : [];
}

export function maxSupportLevel(card) {
  const baseLevel = { 1: 20, 2: 25, 3: 30 }[Number(card?.rarity)];
  const limitBreak = Number(card?.limit_break);
  if (!baseLevel || !Number.isFinite(limitBreak)) return null;
  return baseLevel + Math.max(0, Math.min(4, limitBreak)) * 5;
}

export function specialUniqueUnlocked(card) {
  const unlockLevel = Number(card?.special_unique_level);
  const supportLevel = maxSupportLevel(card);
  if (!Number.isFinite(unlockLevel) || supportLevel === null) return true;
  return supportLevel >= unlockLevel;
}

function effects(card) {
  return specialUniqueUnlocked(card) ? allEffects(card) : [];
}

function hasMetadata(card) {
  return Array.isArray(card?.special_uniques);
}

function context(options = {}) {
  return {
    bond: n(options.bond, GLOBAL_UNIQUE_CONTEXT.bond),
    deckTypes: n(options.deckTypes, GLOBAL_UNIQUE_CONTEXT.deckTypes),
    fans: n(options.fans, GLOBAL_UNIQUE_CONTEXT.fans),
    matchingSkills: n(
      options.matchingSkills,
      GLOBAL_UNIQUE_CONTEXT.matchingSkills,
    ),
    currentEnergy: n(options.currentEnergy, GLOBAL_UNIQUE_CONTEXT.currentEnergy),
    maxEnergy: n(options.maxEnergy, GLOBAL_UNIQUE_CONTEXT.maxEnergy),
    totalBond: n(options.totalBond, GLOBAL_UNIQUE_CONTEXT.totalBond),
    supportsOnTraining: n(
      options.supportsOnTraining,
      GLOBAL_UNIQUE_CONTEXT.supportsOnTraining,
    ),
    friendshipTrainings: n(
      options.friendshipTrainings,
      GLOBAL_UNIQUE_CONTEXT.friendshipTrainings,
    ),
    facilityLevel: Math.max(1, Math.min(5, n(options.facilityLevel, 3))),
  };
}

function type101BonusPairs(effect) {
  return [
    [n(effect?.value_1), n(effect?.value_2)],
    [n(effect?.value_3), n(effect?.value_4)],
  ].filter(([bonusType, value]) => bonusType > 0 && value !== 0);
}

// Only unlocked, modelled bond-gated effects can change a projection slice.
export function nextUniqueBondThreshold(card, bond) {
  let next = Infinity;
  for (const effect of effects(card)) {
    const type = Number(effect?.type);
    const modelled =
      type === 102 ||
      (type === 101 && type101BonusPairs(effect).some(([bonusType]) =>
        TYPE_101_SUPPORTED_BONUSES.has(bonusType)));
    if (!modelled) continue;
    const threshold = n(effect.value, 80);
    if (threshold > bond && threshold <= 100)
      next = Math.min(next, threshold);
  }
  return next;
}

function type101Modifiers(card, bond) {
  const flattened = {
    friendship: 0,
    motivation: 0,
    training: 0,
    specialty: 0,
    stats: new Array(6).fill(0),
  };
  const active = {
    friendship: 0,
    motivation: 0,
    training: 0,
    specialty: 0,
    stats: new Array(6).fill(0),
  };

  const unlocked = specialUniqueUnlocked(card);
  for (const effect of allEffects(card)) {
    if (Number(effect?.type) !== 101) continue;
    const destination = unlocked && bond >= n(effect.value, 80) ? active : null;
    for (const [bonusType, value] of type101BonusPairs(effect)) {
      const statIndex = TYPE_101_STAT_INDEX.get(bonusType);
      if (statIndex !== undefined) {
        flattened.stats[statIndex] += value;
        if (destination) destination.stats[statIndex] += value;
      } else if (bonusType === 41) {
        for (let stat = 0; stat < 5; stat++) {
          flattened.stats[stat] += value;
          if (destination) destination.stats[stat] += value;
        }
      } else if (bonusType === 1) {
        flattened.friendship += value / 100;
        if (destination) destination.friendship += value / 100;
      } else if (bonusType === 2) {
        flattened.motivation += value / 100;
        if (destination) destination.motivation += value / 100;
      } else if (bonusType === 8) {
        flattened.training += value / 100;
        if (destination) destination.training += value / 100;
      } else if (bonusType === 19) {
        // Specialty Priority arrives as a percentage multiplier, not as weight
        // points: the data pairs `type 19 value 20` with `unique_specialty 1.2`
        // and this bond-gated `40` with `fs_specialty 1.4`. Both sides are
        // multiplier deltas, so both are scaled the same way.
        flattened.specialty += value / 100;
        if (destination) destination.specialty += value / 100;
      }
    }
  }

  // Euophrys flattens type 101 into friendship-only fields. Remove only the
  // portion that is actually present, so raw-only fixtures are not over-corrected.
  const baked = {
    friendship: Math.min(
      flattened.friendship,
      Math.max(0, n(card?.unique_fs_bonus, 1) - 1),
    ),
    motivation: Math.min(
      flattened.motivation,
      Math.max(0, n(card?.fs_motivation)),
    ),
    training: Math.min(
      flattened.training,
      Math.max(0, n(card?.fs_training)),
    ),
    specialty: Math.min(
      flattened.specialty,
      Math.max(0, n(card?.fs_specialty, 1) - 1),
    ),
    stats: flattened.stats.map((value, stat) =>
      Math.min(value, Math.max(0, n(card?.fs_stats?.[stat]))),
    ),
  };

  return { active, baked };
}

function lockedFlattenedModifiers(card) {
  const result = {
    training: 0,
    motivation: 0,
    friendship: 0,
    rainbowTraining: 0,
    rainbowMotivation: 0,
    stats: new Array(6).fill(0),
    startingStats: new Array(5).fill(0),
    specialtyFactor: 0,
    startingBond: 0,
  };
  if (specialUniqueUnlocked(card)) return result;

  const available = {
    training: Math.max(0, n(card?.tb, 1) - 1),
    motivation: Math.max(0, n(card?.mb, 1) - 1),
    friendship: Math.max(0, n(card?.unique_fs_bonus, 1) - 1),
    rainbowTraining: Math.max(0, n(card?.fs_training)),
    rainbowMotivation: Math.max(0, n(card?.fs_motivation)),
    specialtyFactor: Math.max(0, n(card?.unique_specialty, 1) - 1),
    startingBond: Math.max(0, n(card?.sb)),
    startingStats: new Array(5)
      .fill(0)
      .map((_, stat) => Math.max(0, n(card?.starting_stats?.[stat]))),
    stats: new Array(6)
      .fill(0)
      .map((_, stat) => Math.max(0, n(card?.stat_bonus?.[stat]))),
  };
  const subtract = (field, value) => {
    const amount = Math.min(available[field], Math.max(0, value));
    result[field] -= amount;
    available[field] -= amount;
  };
  const subtractStat = (stat, value) => {
    const amount = Math.min(available.stats[stat], Math.max(0, value));
    result.stats[stat] -= amount;
    available.stats[stat] -= amount;
  };
  const subtractStartingStat = (stat, value) => {
    const amount = Math.min(
      available.startingStats[stat],
      Math.max(0, value),
    );
    result.startingStats[stat] -= amount;
    available.startingStats[stat] -= amount;
  };

  for (const effect of allEffects(card)) {
    const type = Number(effect?.type);
    const value = n(effect?.value);
    if (type === 1) subtract("friendship", value / 100);
    else if (type === 2) subtract("motivation", value / 100);
    else if (type >= 3 && type <= 7) subtractStat(type - 3, value);
    else if (type === 8) subtract("training", value / 100);
    else if (type >= 9 && type <= 13)
      subtractStartingStat(type - 9, value);
    else if (type === 14) subtract("startingBond", value);
    else if (type === 19) {
      const amount = Math.min(
        available.specialtyFactor,
        Math.max(0, value / 100),
      );
      result.specialtyFactor += amount;
      available.specialtyFactor -= amount;
    } else if (type === 30) subtractStat(5, value);
    else if (type === 32) subtract("rainbowMotivation", value / 100);
    else if (type === 102) subtract("rainbowTraining", 0.2);
    else if (type === 107) subtract("friendship", 0.07);
    else if (type === 108) subtract("training", 0.12);
    else if (type === 109 || type === 111) subtract("training", 0.15);
  }
  return result;
}

function declaresEffectType(card, effectType) {
  return allEffects(card).some(
    (effect) => Number(effect?.type) === Number(effectType),
  );
}

/**
 * A flattened field stands in for the raw effect only when that effect is
 * absent from the card's metadata — otherwise the raw effect already models it
 * and adding the field again would double count. A card whose unique is still
 * locked at this limit break gets neither.
 */
function usesFlattenedField(card, field) {
  if (hasMetadata(card) && !specialUniqueUnlocked(card)) return false;
  return !declaresEffectType(card, FLATTENED_FIELD_EQUIVALENT_TYPES[field]);
}

export function friendshipRampBonus(card, friendshipTrainings) {
  const step = n(card?.fs_ramp?.[0]);
  const cap = n(card?.fs_ramp?.[1]);
  if (step <= 0) return 0;
  return (
    Math.min(cap, step * Math.max(0, n(friendshipTrainings))) / 100
  );
}

/**
 * Training and friendship deltas that come from Euophrys' flattened unique
 * fields rather than from raw effect metadata.
 */
export function flattenedFieldModifiers(card, uniqueContext, rainbow = false) {
  let trainingDelta = 0;
  let friendshipDelta = 0;

  if (n(card?.crowd_bonus) !== 0 && usesFlattenedField(card, "crowd_bonus"))
    trainingDelta +=
      n(card.crowd_bonus) *
      Math.max(1, Math.min(5, uniqueContext.supportsOnTraining));

  if (
    n(card?.highlander_training) !== 0 &&
    usesFlattenedField(card, "highlander_training") &&
    uniqueContext.deckTypes >= n(card?.highlander_threshold, 99)
  )
    trainingDelta += n(card.highlander_training);

  if (n(card?.fan_bonus) !== 0 && usesFlattenedField(card, "fan_bonus"))
    trainingDelta +=
      n(card.fan_bonus) *
      (Math.min(
        FAN_BONUS_MAX_POINTS,
        Math.floor(Math.max(0, uniqueContext.fans) / FAN_BONUS_PER_POINT),
      ) /
        100);

  if (rainbow && usesFlattenedField(card, "fs_ramp"))
    friendshipDelta += friendshipRampBonus(
      card,
      uniqueContext.friendshipTrainings,
    );

  return { trainingDelta, friendshipDelta };
}

/** Starting bond a card's unique gives to every support in the deck. */
function sharedStartingBond(card) {
  return effects(card)
    .filter(
      (effect) =>
        Number(effect?.type) === 115 &&
        n(effect.value) === STARTING_BOND_BONUS,
    )
    .reduce((total, effect) => total + n(effect.value_1), 0);
}

/**
 * Bond the card starts the run with. `deck` lists every support in the deck,
 * this card included, so bond shared by a deckmate's unique is counted.
 */
export function effectiveStartingBond(card, deck = [card]) {
  const locked = lockedFlattenedModifiers(card);
  const baked = declaresEffectType(card, 115)
    ? Math.min(TYPE_115_BAKED_BOND, n(card?.sb))
    : 0;
  const shared = deck.reduce(
    (total, member) => total + sharedStartingBond(member),
    0,
  );
  return Math.max(0, n(card?.sb) + locked.startingBond - baked + shared);
}

export function effectiveStartingStats(card) {
  const locked = lockedFlattenedModifiers(card);
  return new Array(6).fill(0).map((_, stat) =>
    stat < 5
      ? Math.max(
          0,
          n(card?.starting_stats?.[stat]) + locked.startingStats[stat],
        )
      : 0,
  );
}

export function specialUniqueTypes(card) {
  return allEffects(card)
    .map((effect) => Number(effect?.type))
    .filter(Number.isFinite);
}

export function hasFacilityLevelUnique(card) {
  return effects(card).some((effect) => Number(effect?.type) === 111);
}

export function facilityTrainingBonus(card, facilityLevel = 3) {
  let result = n(card?.tb, 1);
  for (const effect of effects(card)) {
    if (Number(effect?.type) !== 111) continue;
    const perLevel = n(effect.value_1, 5) / 100;
    result += Math.max(1, Math.min(5, n(facilityLevel, 3))) * perLevel - 0.15;
  }
  return result;
}

export function resolveUniqueModifiers(card, trainingType, options = {}) {
  const uniqueContext = context(options);
  const rainbow = Boolean(options.rainbow);
  const type101 = type101Modifiers(card, uniqueContext.bond);
  const locked = lockedFlattenedModifiers(card);
  let trainingDelta = type101.active.training + locked.training;
  let rainbowTrainingDelta = -type101.baked.training + locked.rainbowTraining;
  let motivationDelta = type101.active.motivation + locked.motivation;
  let rainbowMotivationDelta =
    -type101.baked.motivation + locked.rainbowMotivation;
  let friendshipDelta =
    type101.active.friendship - type101.baked.friendship + locked.friendship;

  const skillCountStats = new Array(6).fill(0);

  const flattened = flattenedFieldModifiers(card, uniqueContext, rainbow);
  trainingDelta += flattened.trainingDelta;
  friendshipDelta += flattened.friendshipDelta;

  for (const effect of effects(card)) {
    const type = Number(effect?.type);
    switch (type) {
      case 102: {
        rainbowTrainingDelta -= 0.2;
        if (
          uniqueContext.bond >= n(effect.value, 80) &&
          Number(trainingType) !== Number(card.type)
        )
          trainingDelta += n(effect.value_1, 20) / 100;
        break;
      }
      case 103:
        if (uniqueContext.deckTypes >= n(effect.value))
          trainingDelta += n(effect.value_1) / 100;
        break;
      case 104: {
        const fansPerPoint = Math.max(1, n(effect.value, 10000));
        const maxPoints = Math.max(0, n(effect.value_1, 20));
        trainingDelta +=
          Math.min(maxPoints, Math.floor(Math.max(0, uniqueContext.fans) / fansPerPoint)) /
          100;
        break;
      }
      case 106:
        if (rainbow) {
          const maxTrainings = Math.max(0, n(effect.value, 5));
          const step = Math.max(0, n(effect.value_2, 3));
          friendshipDelta +=
            Math.min(maxTrainings, Math.max(0, uniqueContext.friendshipTrainings)) *
            step /
            100;
        }
        break;
      case 107:
        if (rainbow) {
          const energyFloor = n(effect.value_2, 30);
          const maxBonus = n(effect.value_3, 15);
          const minBonus = n(effect.value_4, 5);
          const energy = Math.max(energyFloor, uniqueContext.currentEnergy);
          const percent = Math.max(
            minBonus,
            maxBonus - Math.floor((energy - energyFloor) * 0.15),
          );
          friendshipDelta += percent / 100 - 0.07;
        }
        break;
      case 108: {
        const baselineEnergy = n(effect.value_1, 100);
        const energyStep = 4;
        const bonusPerStep = 3;
        const basePercent = n(effect.value_3, 5);
        const capPercent = n(effect.value_4, 20);
        const steps = Math.max(
          0,
          Math.floor((uniqueContext.maxEnergy - baselineEnergy) / energyStep),
        );
        const actual =
          Math.min(capPercent, basePercent + steps * bonusPerStep) / 100;
        trainingDelta += actual - 0.12;
        break;
      }
      case 109: {
        const bondPerPoint = Math.max(1, n(effect.value_1, 30));
        const actual =
          Math.min(20, Math.floor(Math.max(0, uniqueContext.totalBond) / bondPerPoint)) /
          100;
        trainingDelta += actual - 0.15;
        break;
      }
      case 110:
        trainingDelta +=
          Math.max(1, Math.min(5, uniqueContext.supportsOnTraining)) *
          n(effect.value_1, 5) /
          100;
        break;
      case 113:
        // Motivation (bonus type 2) already arrives in `fs_motivation`.
        if (n(effect.value) === 8)
          rainbowTrainingDelta += n(effect.value_1) / 100;
        break;
      case 114: {
        const minPercent = n(effect.value_1, 5);
        const maxPercent = n(effect.value_2, 20);
        const energyShare =
          Math.max(0, Math.min(100, uniqueContext.currentEnergy)) / 100;
        trainingDelta +=
          (minPercent + (maxPercent - minPercent) * energyShare) / 100 - 0.15;
        break;
      }
      case 116: {
        const bonusType = n(effect.value_1);
        if (!isSkillCountBonusModeled(bonusType)) break;
        const stat = bonusType - 3;
        const bonus =
          n(effect.value_2) *
          Math.max(0, Math.min(n(effect.value_3), uniqueContext.matchingSkills));
        skillCountStats[stat] -= Math.min(
          TYPE_116_BAKED_STAT,
          Math.max(0, n(card?.stat_bonus?.[stat])),
        );
        if (bonusType === 8) trainingDelta += bonus / 100;
        else skillCountStats[stat] += bonus;
        break;
      }
    }
  }

  return {
    trainingDelta,
    rainbowTrainingDelta,
    motivationDelta,
    rainbowMotivationDelta,
    friendshipDelta,
    conditionalStatBonus: type101.active.stats.map(
      (value, stat) => value + locked.stats[stat] + skillCountStats[stat],
    ),
    rainbowStatBonusDelta: type101.baked.stats.map((value) => -value),
    conditionalSpecialtyFactor: type101.active.specialty,
    flattenedSpecialtyFactorDelta: type101.baked.specialty,
    lockedSpecialtyFactorDelta: locked.specialtyFactor,
    context: uniqueContext,
  };
}

/**
 * Bond-gated bonuses split the same way whole effects do: a bonus the formula
 * has no term for is a dropped modifier, while one that is simply outside the
 * metric is a scope note.
 */
function type101Notes(effect) {
  const formula = [];
  const scope = [];
  for (const key of ["value_1", "value_3"]) {
    const bonusType = Number(effect?.[key]);
    if (!Number.isFinite(bonusType) || bonusType <= 0) continue;
    if (TYPE_101_SUPPORTED_BONUSES.has(bonusType)) continue;
    const outside = TYPE_101_OUTSIDE_BONUSES.get(bonusType);
    if (outside) scope.push(outside);
    else formula.push(`bond-gated bonus type ${bonusType} is not modeled`);
  }
  return { formula, scope };
}

/** Same split for the uniques that name the bonus they grant. */
function namedBonusNotes(effect) {
  const type = Number(effect.type);
  if (type === 113) {
    const bonusType = n(effect.value);
    if (bonusType === 2 || bonusType === 8) return { formula: [], scope: [] };
    const outside = OUTSIDE_METRIC_TYPES.get(bonusType);
    return outside
      ? { formula: [], scope: [outside] }
      : {
          formula: [`friendship-training bonus type ${bonusType} is not modeled`],
          scope: [],
        };
  }
  const bonusType = n(effect.value_1);
  return {
    formula: isSkillCountBonusModeled(bonusType)
      ? []
      : [`skill-count bonus type ${bonusType} is not modeled`],
    scope: [],
  };
}

/**
 * Uniques the formula prices off a pinned context assumption rather than off
 * the player's actual run state.
 */
function contextPinnedNotes(card, options) {
  const pinned = new Set();
  for (const type of CONTEXT_PINNED_TYPES.keys())
    if (effects(card).some((effect) => Number(effect?.type) === type))
      pinned.add(type);

  for (const [field, type] of Object.entries(CONTEXT_PINNED_FIELDS)) {
    const value = field === "fs_ramp" ? n(card?.fs_ramp?.[0]) : n(card?.[field]);
    if (value !== 0 && usesFlattenedField(card, field)) pinned.add(type);
  }
  if (!pinned.size) return [];

  // Quote the settings the reader is actually looking at, not the module
  // defaults — this is the one note that names a number, so a stale one is
  // worse than none.
  const resolved = context(options);
  const notes = [
    `this value assumes ${[...pinned]
      .map((type) => {
        const { key, label } = CONTEXT_PINNED_TYPES.get(type);
        return label(resolved[key]);
      })
      .join(", ")}, and moves when that changes`,
  ];

  if (
    options?.rampsFans &&
    [...pinned].some((type) => CONTEXT_PINNED_TYPES.get(type).ramps)
  )
    notes.push(
      "fans ramp from zero across the run, so that figure is where the career ends rather than a constant",
    );

  return notes;
}

/**
 * Splits what the model could not do with a card into two kinds.
 *
 * `formulaNotes` are reasons the displayed number may be wrong: effects that
 * never reached the formula, or values priced off a pinned assumption.
 * `scopeNotes` describe what the metric deliberately does not cover, which is
 * a property of the tool rather than a defect in the card's number.
 *
 * `options` carries the reader's current settings so a pinned assumption is
 * quoted at the value actually in use rather than at the module default.
 * Pass `rampsFans` for the run projection, which ramps fans across the career.
 */
export function uniqueModelWarnings(card, profileKey, options = {}) {
  const formulaNotes = [];
  const scopeNotes = [];

  if (Number(card?.type) >= 5)
    scopeNotes.push(
      "friend and group supports contribute mostly through hints, energy, and event size, which are outside the training-output metric",
    );
  if (n(card?.wisdom_recovery) > 0)
    scopeNotes.push(
      "Wit energy recovery from this support is outside the current action-economy model",
    );

  if (!hasMetadata(card)) {
    formulaNotes.push("raw unique metadata was unavailable for this support");
    return {
      severity: MODEL_CONFIDENCE.MISSING,
      formulaNotes,
      scopeNotes,
    };
  }

  const coverage =
    UNIQUE_PROFILE_COVERAGE[profileKey] || GLOBAL_UNIQUE_COVERAGE;
  let missing = false;

  for (const effect of effects(card)) {
    const type = Number(effect?.type);
    if (!Number.isFinite(type)) {
      formulaNotes.push("an unrecognized unique effect is present");
      missing = true;
      continue;
    }
    if (type === 101 || type === 113 || type === 116) {
      const notes = type === 101 ? type101Notes(effect) : namedBonusNotes(effect);
      formulaNotes.push(...notes.formula);
      scopeNotes.push(...notes.scope);
      if (notes.formula.length) missing = true;
      continue;
    }
    if (type === 115)
      scopeNotes.push(
        "the starting bond this unique gives the rest of the deck is only scored in the deck projection",
      );
    if (
      SUPPORTED_SPECIAL_TYPES.has(type) ||
      FLATTENED_TRAINING_TYPES.has(type) ||
      SILENTLY_IGNORED_TYPES.has(type)
    )
      continue;
    const outside = OUTSIDE_METRIC_TYPES.get(type);
    if (outside) {
      scopeNotes.push(outside);
      continue;
    }
    formulaNotes.push(`unique type ${type} is not certified for ${coverage}`);
    missing = true;
  }

  const pinned = contextPinnedNotes(card, options);
  formulaNotes.push(...pinned);

  let severity = MODEL_CONFIDENCE.MODELLED;
  if (missing) severity = MODEL_CONFIDENCE.MISSING;
  else if (pinned.length) severity = MODEL_CONFIDENCE.ASSUMED;

  return {
    severity,
    formulaNotes: [...new Set(formulaNotes)],
    scopeNotes: [...new Set(scopeNotes)],
  };
}

/**
 * How many friendship trainings a ramping unique needs before it caps, whether
 * the ramp arrives as a raw type-106 effect or as a flattened `fs_ramp` field.
 */
export function rampTrainingCap(card) {
  const ramp = effects(card).find((effect) => Number(effect?.type) === 106);
  if (ramp) return Math.max(0, n(ramp.value, 5));
  const step = n(card?.fs_ramp?.[0]);
  if (step > 0 && usesFlattenedField(card, "fs_ramp"))
    return Math.max(0, n(card?.fs_ramp?.[1]) / step);
  return 0;
}

export function averageFriendshipTrainingsForCareer(card, rainbowClicks) {
  const maxTrainings = rampTrainingCap(card);
  if (!maxTrainings || rainbowClicks <= 0) return 0;
  const fullClicks = Math.floor(rainbowClicks);
  const fractional = Math.max(0, rainbowClicks - fullClicks);
  let weightedCount = 0;
  let weight = 0;
  for (let click = 0; click < fullClicks; click++) {
    weightedCount += Math.min(click, maxTrainings);
    weight += 1;
  }
  if (fractional > 0) {
    weightedCount += Math.min(fullClicks, maxTrainings) * fractional;
    weight += fractional;
  }
  return weight > 0 ? weightedCount / weight : 0;
}

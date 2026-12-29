import { RELATION_VALUES, type RelationPrefix } from './constants.js';

export interface ParsedRelation {
  relation: RelationPrefix | '';
  relationName: string;
  /** Original combined string preserved when unparseable */
  raw: string;
  parsed: boolean;
}

const RELATION_PREFIX_REGEX = /^(S\/O|W\/O|D\/O)\b[\s.:,-]*(.*)$/i;

/**
 * Safely parses legacy prefixed father/husband strings like "S/O Paula Trujillo".
 * Handles accidentally repeated prefixes (e.g. "S/O S/O Name") by stripping duplicate leading prefixes.
 * Preserves the original text in `relationName` when no supported prefix is matched.
 */
export function parseRelationPrefix(input: string | null | undefined): ParsedRelation {
  const raw = (input ?? '').trim();
  if (!raw) {
    return { relation: '', relationName: '', raw: '', parsed: false };
  }

  const firstMatch = raw.match(RELATION_PREFIX_REGEX);
  if (!firstMatch) {
    return { relation: '', relationName: raw, raw, parsed: false };
  }

  const prefix = firstMatch[1].toUpperCase() as RelationPrefix;
  let rest = (firstMatch[2] ?? '').trim();

  // Strip accidentally duplicated identical/supported prefixes (legacy Laravel bug)
  let safetyCounter = 0;
  while (safetyCounter < 5) {
    const dupMatch = rest.match(RELATION_PREFIX_REGEX);
    if (!dupMatch) break;
    rest = (dupMatch[2] ?? '').trim();
    safetyCounter += 1;
  }

  const validPrefix = RELATION_VALUES.includes(prefix) ? prefix : '';
  return {
    relation: validPrefix,
    relationName: rest,
    raw,
    parsed: Boolean(validPrefix),
  };
}

/**
 * Combines separate relation and name cleanly without duplicating any prefix.
 */
export function combineRelationAndName(
  relation: string | null | undefined,
  relationName: string | null | undefined,
  legacyFatherHusband?: string | null | undefined
): { relation: string | null; relationName: string | null; fatherhusband: string } {
  const cleanRel = (relation ?? '').trim().toUpperCase();
  const rawName = (relationName ?? '').trim();

  if (cleanRel && RELATION_VALUES.includes(cleanRel as RelationPrefix)) {
    // Strip any accidental leading prefix from name so it is never rendered twice
    const stripped = parseRelationPrefix(rawName);
    const finalName = stripped.parsed ? stripped.relationName : rawName;
    const combined = finalName ? `${cleanRel} ${finalName}` : cleanRel;
    return {
      relation: cleanRel,
      relationName: finalName || null,
      fatherhusband: combined,
    };
  }

  if (rawName) {
    const parsed = parseRelationPrefix(rawName);
    if (parsed.parsed) {
      return {
        relation: parsed.relation || null,
        relationName: parsed.relationName || null,
        fatherhusband: parsed.relationName ? `${parsed.relation} ${parsed.relationName}` : parsed.relation,
      };
    }
    return {
      relation: null,
      relationName: rawName,
      fatherhusband: rawName,
    };
  }

  const fallback = (legacyFatherHusband ?? '').trim();
  const parsedFallback = parseRelationPrefix(fallback);
  if (parsedFallback.parsed) {
    return {
      relation: parsedFallback.relation || null,
      relationName: parsedFallback.relationName || null,
      fatherhusband: parsedFallback.relationName
        ? `${parsedFallback.relation} ${parsedFallback.relationName}`
        : parsedFallback.relation,
    };
  }

  return {
    relation: null,
    relationName: fallback || null,
    fatherhusband: fallback,
  };
}

/**
 * Formats a patient record's father/husband display string without duplicating prefixes.
 */
export function formatRelationDisplay(
  relation?: string | null,
  relationName?: string | null,
  fatherhusband?: string | null
): string {
  const r = (relation ?? '').trim().toUpperCase();
  const rn = (relationName ?? '').trim();
  if (r && rn) {
    const parsedName = parseRelationPrefix(rn);
    const cleanName = parsedName.parsed ? parsedName.relationName : rn;
    return `${r} ${cleanName}`.trim();
  }
  const legacy = (fatherhusband ?? '').trim();
  if (!legacy) return rn;
  const parsedLegacy = parseRelationPrefix(legacy);
  if (parsedLegacy.parsed) {
    return parsedLegacy.relationName
      ? `${parsedLegacy.relation} ${parsedLegacy.relationName}`
      : parsedLegacy.relation;
  }
  return legacy;
}

import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from "@capacitor-community/sqlite";
import type { Category, Group, MediaItem, Resource, Skill, StoryboardFrame } from "./types";
import { keyPointSections } from "./keyPoints";

const sqlite = new SQLiteConnection(CapacitorSQLite);
let db: SQLiteDBConnection | null = null;

const CATALOGUE_DB = "catalogue";

export async function openCatalogue(): Promise<boolean> {
  // activate() and rollback() reopen the catalogue, then the app opens it
  // again to reload. The plugin refuses a second connection to the same
  // database, which would leave the app showing no content until relaunched.
  if (db) return true;
  try {
    const exists = await sqlite.isDatabase(CATALOGUE_DB);
    if (!exists.result) return false;
    db = await sqlite.createConnection(CATALOGUE_DB, false, "no-encryption", 1, true);
    await db.open();
    return true;
  } catch {
    db = null;
    return false;
  }
}

export async function closeCatalogue(): Promise<void> {
  if (!db) return;
  await db.close();
  await sqlite.closeConnection(CATALOGUE_DB, true);
  db = null;
}

export function isOpen(): boolean {
  return db !== null;
}

async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (!db) return [];
  const result = await db.query(sql, params);
  return (result.values ?? []) as T[];
}

export async function getMetadata(key: string): Promise<string | null> {
  const rows = await query<{ value: string }>("SELECT value FROM metadata WHERE key = ?", [key]);
  return rows[0]?.value ?? null;
}

export async function listGroups(): Promise<Group[]> {
  return query("SELECT * FROM groups ORDER BY position, name COLLATE NOCASE");
}

export async function listCategories(): Promise<Category[]> {
  return query("SELECT * FROM categories ORDER BY (group_id IS NULL), group_id, position, name COLLATE NOCASE");
}

export async function listSkills(): Promise<Skill[]> {
  return query("SELECT * FROM skills ORDER BY title COLLATE NOCASE");
}

export async function getSkill(id: number): Promise<Skill | null> {
  const rows = await query<Skill>("SELECT * FROM skills WHERE id = ?", [id]);
  return rows[0] ?? null;
}

export async function getCategory(id: number): Promise<Category | null> {
  const rows = await query<Category>("SELECT * FROM categories WHERE id = ?", [id]);
  return rows[0] ?? null;
}

export async function getSkillBySlug(slug: string): Promise<Skill | null> {
  const rows = await query<Skill>("SELECT * FROM skills WHERE slug = ?", [slug]);
  return rows[0] ?? null;
}

export async function listResources(skillId: number): Promise<Resource[]> {
  return query("SELECT * FROM resources WHERE skill_id = ? ORDER BY position, id", [skillId]);
}

export async function listStoryboardFrames(resourceId: number): Promise<StoryboardFrame[]> {
  return query("SELECT * FROM storyboard_frames WHERE resource_id = ? ORDER BY position", [resourceId]);
}

/** Every resource in the catalogue, for comparing one release with another. */
export async function listAllResources(): Promise<Resource[]> {
  return query("SELECT * FROM resources ORDER BY skill_id, position, id");
}

/** Every storyboard frame in the catalogue, for comparing releases. */
export async function listAllStoryboardFrames(): Promise<StoryboardFrame[]> {
  return query("SELECT * FROM storyboard_frames ORDER BY resource_id, position");
}

/** What a skill offers, for the summary on its library card. Only what the
 *  catalogue records: video length isn't stored, so a video is just "a video". */
export interface ResourceSummary {
  /** A video that plays on the iPad (not one that streams online). */
  video: boolean;
  /** Frames in the skill's first storyboard, or null without a storyboard. */
  storyboardSteps: number | null;
  pdf: boolean;
  keyPoints: boolean;
}

export async function listResourceSummaries(): Promise<Map<number, ResourceSummary>> {
  const [rows, skills] = await Promise.all([
    query<{ skill_id: number; type: string; asset: string | null; frames: number }>(
      `SELECT r.skill_id, r.type, r.asset,
              (SELECT COUNT(*) FROM storyboard_frames f WHERE f.resource_id = r.id) AS frames
       FROM resources r ORDER BY r.skill_id, r.position, r.id`
    ),
    listSkills(),
  ]);
  const summaries = new Map<number, ResourceSummary>();
  const summaryFor = (skillId: number) => {
    let summary = summaries.get(skillId);
    if (!summary) {
      summary = { video: false, storyboardSteps: null, pdf: false, keyPoints: false };
      summaries.set(skillId, summary);
    }
    return summary;
  };
  for (const row of rows) {
    const summary = summaryFor(row.skill_id);
    if (row.type === "local_video" || (row.type === "video" && row.asset)) summary.video = true;
    else if (row.type === "pdf") summary.pdf = true;
    else if (row.type === "storyboard" && summary.storyboardSteps === null) summary.storyboardSteps = Number(row.frames);
  }
  for (const skill of skills) {
    if (keyPointSections(skill).length > 0) summaryFor(skill.id).keyPoints = true;
  }
  return summaries;
}

export async function getMedia(id: number): Promise<MediaItem | null> {
  const rows = await query<MediaItem>("SELECT * FROM media WHERE id = ?", [id]);
  return rows[0] ?? null;
}

export async function listMedia(): Promise<MediaItem[]> {
  return query("SELECT * FROM media ORDER BY id");
}

export async function searchSkills(term: string): Promise<Skill[]> {
  // Match % and _ literally, so a search for "50%" isn't a wildcard.
  const like = `%${term.replace(/[\\%_]/g, "\\$&")}%`;
  return query(
    `SELECT s.* FROM skills s
     LEFT JOIN categories c ON c.id = s.category_id
     WHERE s.title LIKE ? ESCAPE '\\' OR s.description LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\'
     ORDER BY s.title COLLATE NOCASE`,
    [like, like, like]
  );
}

export async function getContentSchemaVersion(): Promise<number> {
  const v = await getMetadata("content_schema_version");
  return v ? Number(v) : 0;
}

export async function getReleaseInfo(): Promise<{
  id: string;
  version: string;
  createdAt: string;
} | null> {
  const id = await getMetadata("release_id");
  const version = await getMetadata("release_version");
  const createdAt = await getMetadata("created_at");
  if (!id || !version) return null;
  return { id, version, createdAt: createdAt ?? "" };
}

import { randomUUID } from 'node:crypto';

// Snapshot labels in the same transaction as the action, before its target disappears.
export async function recordDecision(connection, {id = randomUUID(), action, type, targetId, subjectId, actor, label, recipeTitle = null, reason}) {
  await connection.execute(
    `INSERT INTO moderation_decisions
      (id,action,target_type,target_id,subject_user_id,moderator_id,moderator_name,subject_label,recipe_title,reason)
      VALUES(?,?,?,?,?,?,?,?,?,?)`,
    [id, action, type, targetId, subjectId, actor.id, actor.display_name, label, recipeTitle, reason],
  );
}

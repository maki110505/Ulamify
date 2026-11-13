USE ulamify;
CREATE TABLE IF NOT EXISTS moderation_decisions (
    id VARCHAR(64) PRIMARY KEY,
    action ENUM('dismissed','removed','banned','unbanned') NOT NULL,
    target_type ENUM('recipe','review','account') NOT NULL,
    target_id VARCHAR(64) NOT NULL,
    subject_user_id VARCHAR(64),
    moderator_id VARCHAR(64),
    moderator_name VARCHAR(60) NOT NULL,
    subject_label VARCHAR(2000) NOT NULL,
    recipe_title VARCHAR(100),
    reason VARCHAR(1000) NOT NULL,
    decided_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX idx_decisions_recent (decided_at,id),
    INDEX idx_decisions_subject (subject_user_id,decided_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Import decisions that can be reconstructed from existing reports.
INSERT INTO moderation_decisions
    (id,action,target_type,target_id,subject_user_id,moderator_id,moderator_name,subject_label,recipe_title,reason,decided_at)
SELECT p.id,p.status,p.target_type,p.target_id,COALESCE(r.author_id,v.user_id),p.moderator_id,
       COALESCE(m.display_name,'Deleted account'),p.target_excerpt,COALESCE(r.title,parent.title),
       COALESCE(NULLIF(p.moderator_note,''),p.reason),p.resolved_at
FROM reports p
LEFT JOIN users m ON m.id=p.moderator_id
LEFT JOIN recipes r ON r.id=p.recipe_id
LEFT JOIN reviews v ON v.id=p.review_id
LEFT JOIN recipes parent ON parent.id=v.recipe_id
WHERE p.resolved_at IS NOT NULL AND p.status IN ('dismissed','removed')
  AND NOT EXISTS (SELECT 1 FROM moderation_decisions d WHERE d.id=p.id);

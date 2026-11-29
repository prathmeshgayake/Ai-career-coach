-- ====================================================================
-- AI CAREER COACH - CORE DBMS RELATIONAL QUERIES FOR PRESENTATION/VIVA
-- ====================================================================

-- --------------------------------------------------------------------
-- QUERY 1: Multi-Table INNER JOIN (Student + Repo + Job + Analysis)
-- Demonstrates: 4-table relational join using Foreign Keys
-- --------------------------------------------------------------------
SELECT 
    u.name AS student_name,
    u.email AS student_email,
    r.repo_name,
    r.repo_url,
    j.title AS target_job_title,
    j.company AS hiring_company,
    a.latest_commit_sha,
    a.status AS analysis_status,
    a.created_at AS evaluated_at
FROM analyses a
JOIN users u ON a.user_id = u.user_id
JOIN repositories r ON a.repo_id = r.repo_id
JOIN jobs j ON a.job_id = j.job_id
WHERE u.email = 'prathmeshgayake41@gmail.com';

-- --------------------------------------------------------------------
-- QUERY 2: Group By & Aggregate Function (Skill Status Summary)
-- Demonstrates: GROUP BY, COUNT, and filtering
-- --------------------------------------------------------------------
SELECT 
    s.status AS skill_readiness,
    COUNT(s.skill_id) AS total_skills_evaluated
FROM assessment_skills s
JOIN assessment_versions v ON s.version_id = v.version_id
JOIN analyses a ON v.analysis_id = a.analysis_id
WHERE a.analysis_id = 'ana_demo_session_01'
GROUP BY s.status;

-- --------------------------------------------------------------------
-- QUERY 3: Evidence Proof Extraction with Deep Join
-- Demonstrates: Fetching verbatim code excerpts and GitHub deep links
-- --------------------------------------------------------------------
SELECT 
    s.skill_name,
    e.file_path,
    e.line_number,
    e.code_excerpt,
    e.github_url
FROM evidence_proofs e
JOIN assessment_skills s ON e.skill_id = s.skill_id
ORDER BY s.skill_name;

-- --------------------------------------------------------------------
-- QUERY 4: Subquery / Nested Query (High-Readiness Candidates)
-- Demonstrates: IN subquery filtering candidates with zero skill gaps
-- --------------------------------------------------------------------
SELECT name, email, target_role
FROM users
WHERE user_id IN (
    SELECT a.user_id
    FROM analyses a
    JOIN assessment_versions v ON a.analysis_id = v.analysis_id
    JOIN assessment_skills s ON v.version_id = s.version_id
    WHERE s.status = 'demonstrated'
);

-- --------------------------------------------------------------------
-- QUERY 5: Active Background Monitoring Status
-- Demonstrates: Outer Join to check repos actively polled by daemon
-- --------------------------------------------------------------------
SELECT 
    u.name,
    t.repo_url,
    t.current_commit_sha,
    t.is_active,
    t.poll_interval_minutes,
    t.last_polled_at
FROM tracked_repositories t
JOIN users u ON t.user_id = u.user_id
WHERE t.is_active = TRUE;

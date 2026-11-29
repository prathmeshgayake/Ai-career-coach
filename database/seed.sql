-- ====================================================================
-- AI CAREER COACH - SAMPLE SEED DATA FOR DEMO & TESTING
-- ====================================================================

-- 1. Insert Sample Student User
INSERT INTO users (user_id, name, email, password_hash, target_role, github_username, bio)
VALUES (
    'usr_prathmesh_01',
    'Prathmesh Gayake',
    'prathmeshgayake41@gmail.com',
    '$2a$10$w8Ld1yS6x6T0Rz.E9Mh5Q.1yO7pU2fG9N4C8vK3aX6jL1tO5P9wK2',
    'Full Stack Developer',
    'prathmeshgayake',
    'Aspiring software engineer passionate about TypeScript, React, and backend architectures.'
);

-- 2. Insert Sample Repository
INSERT INTO repositories (repo_id, repo_owner, repo_name, repo_url, default_branch)
VALUES (
    'repo_career_coach',
    'prathmeshgayake',
    'Ai-career-coach',
    'https://github.com/prathmeshgayake/Ai-career-coach',
    'main'
);

-- 3. Insert Curated Target Job Specification
INSERT INTO jobs (job_id, title, company, category, is_live_posting, summary, description)
VALUES (
    'job_fullstack_intern',
    'Full-Stack Developer Intern',
    'TechStars Open Ecosystem',
    'fullstack',
    FALSE,
    'Curated practice job spec bridging React/TypeScript and Node/Express architectures.',
    'Full-Stack Developer Intern developing React frontend interfaces and RESTful Node.js backend microservices.'
);

-- 4. Insert Candidate Analysis Session
INSERT INTO analyses (analysis_id, user_id, repo_id, job_id, latest_commit_sha, current_version, status)
VALUES (
    'ana_demo_session_01',
    'usr_prathmesh_01',
    'repo_career_coach',
    'job_fullstack_intern',
    '9501adc3b47f2e1a8d0b5e4c6f2a1b9e8d7c6b5a',
    1,
    'completed'
);

-- 5. Insert Assessment Version Snapshot
INSERT INTO assessment_versions (version_id, analysis_id, version_number, commit_sha, assessment_engine, model_used)
VALUES (
    'asv_v1_demo',
    'ana_demo_session_01',
    1,
    '9501adc3b47f2e1a8d0b5e4c6f2a1b9e8d7c6b5a',
    'gemini',
    'gemini-3.5-flash'
);

-- 6. Insert Evaluated Skills (Demonstrated vs Partially Demonstrated)
INSERT INTO assessment_skills (skill_id, version_id, skill_name, status, reasoning)
VALUES
(
    'skl_01',
    'asv_v1_demo',
    'Experience developing full-stack web applications using React, TypeScript, and Node.js',
    'demonstrated',
    'Full-stack architecture verified: React components in client/src and Express controllers in server/src.'
),
(
    'skl_02',
    'asv_v1_demo',
    'Ability to design, document, and consume RESTful HTTP APIs with JSON payloads',
    'demonstrated',
    'Clean REST endpoints implemented in server/src/routes/analyses.ts with structured JSON responses.'
),
(
    'skl_03',
    'asv_v1_demo',
    'Strong knowledge of Git version control, pull requests, and code review practices',
    'demonstrated',
    'Clean commit history with semantic commit conventions verified against origin/main.'
);

-- 7. Insert Verifiable Evidence Proofs (Code Excerpts with GitHub URLs)
INSERT INTO evidence_proofs (evidence_id, skill_id, file_path, line_number, code_excerpt, github_url, explanation)
VALUES
(
    'evd_01',
    'skl_01',
    'client/src/App.tsx',
    14,
    'export const App: React.FC = () => { return <AuthProvider><Router>...</Router></AuthProvider>; };',
    'https://github.com/prathmeshgayake/Ai-career-coach/blob/9501adc/client/src/App.tsx#L14',
    'Production React component composition with TypeScript type annotations and Context Providers.'
),
(
    'evd_02',
    'skl_02',
    'server/src/routes/analyses.ts',
    25,
    'router.post("/", analysisRateLimiter, validateCreateAnalysis, async (req: Request, res: Response) => {',
    'https://github.com/prathmeshgayake/Ai-career-coach/blob/9501adc/server/src/routes/analyses.ts#L25',
    'Express REST endpoint design with route-level rate limiting and input validation middlewares.'
);

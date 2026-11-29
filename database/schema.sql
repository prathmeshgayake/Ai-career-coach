-- ====================================================================
-- AI CAREER COACH - DATABASE MANAGEMENT SYSTEM (DBMS)
-- Relational Schema Specification (3NF Normalized PostgreSQL DDL)
-- Course: Database Management Systems
-- ====================================================================

-- Drop tables in reverse order of foreign key dependencies (clean re-run)
DROP TABLE IF EXISTS evidence_proofs CASCADE;
DROP TABLE IF EXISTS assessment_skills CASCADE;
DROP TABLE IF EXISTS assessment_versions CASCADE;
DROP TABLE IF EXISTS tracked_repositories CASCADE;
DROP TABLE IF EXISTS analyses CASCADE;
DROP TABLE IF EXISTS jobs CASCADE;
DROP TABLE IF EXISTS repositories CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- --------------------------------------------------------------------
-- 1. USERS TABLE (Student Authentication & Profile)
-- Normalization: 1NF, 2NF, 3NF satisfied (Surrogate PK: user_id)
-- --------------------------------------------------------------------
CREATE TABLE users (
    user_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    target_role VARCHAR(128) DEFAULT 'Full Stack Developer',
    github_username VARCHAR(128),
    bio TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_email ON users(email);

-- --------------------------------------------------------------------
-- 2. REPOSITORIES TABLE (Source Code Version Control Metadata)
-- Normalization: 3NF (repo_id -> owner, name, url, branch)
-- --------------------------------------------------------------------
CREATE TABLE repositories (
    repo_id VARCHAR(64) PRIMARY KEY,
    repo_owner VARCHAR(128) NOT NULL,
    repo_name VARCHAR(128) NOT NULL,
    repo_url TEXT NOT NULL UNIQUE,
    default_branch VARCHAR(64) DEFAULT 'main',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_repo_owner_name ON repositories(repo_owner, repo_name);

-- --------------------------------------------------------------------
-- 3. JOBS TABLE (Curated and Target Job Role Specifications)
-- Normalization: 3NF (job_id -> title, company, category, description)
-- --------------------------------------------------------------------
CREATE TABLE jobs (
    job_id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    company VARCHAR(255) NOT NULL,
    category VARCHAR(64) NOT NULL, -- 'frontend', 'backend', 'fullstack'
    source_url TEXT,
    is_live_posting BOOLEAN DEFAULT FALSE,
    summary TEXT,
    description TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_jobs_category ON jobs(category);

-- --------------------------------------------------------------------
-- 4. ANALYSES TABLE (Candidate Assessment Sessions)
-- Relational Bridge: Links User, Repository, and Job Specification
-- --------------------------------------------------------------------
CREATE TABLE analyses (
    analysis_id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    repo_id VARCHAR(64) NOT NULL REFERENCES repositories(repo_id) ON DELETE CASCADE,
    job_id VARCHAR(64) NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
    latest_commit_sha VARCHAR(64) NOT NULL,
    current_version INT DEFAULT 1,
    status VARCHAR(32) NOT NULL DEFAULT 'completed', -- 'analyzing', 'completed', 'failed'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_analyses_user_id ON analyses(user_id);
CREATE INDEX idx_analyses_repo_id ON analyses(repo_id);

-- --------------------------------------------------------------------
-- 5. ASSESSMENT_VERSIONS TABLE (Commit Snapshot History)
-- Normalization: 3NF (Captures version progression per commit)
-- --------------------------------------------------------------------
CREATE TABLE assessment_versions (
    version_id VARCHAR(64) PRIMARY KEY,
    analysis_id VARCHAR(64) NOT NULL REFERENCES analyses(analysis_id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    commit_sha VARCHAR(64) NOT NULL,
    assessment_engine VARCHAR(32) NOT NULL DEFAULT 'gemini', -- 'gemini', 'heuristic_fallback'
    model_used VARCHAR(64) DEFAULT 'gemini-3.5-flash',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_analysis_version UNIQUE (analysis_id, version_number)
);

CREATE INDEX idx_assessment_versions_analysis ON assessment_versions(analysis_id);

-- --------------------------------------------------------------------
-- 6. ASSESSMENT_SKILLS TABLE (Skill Match Verdicts per Version)
-- Normalization: 3NF (skill_id -> version_id, skill_name, status, reasoning)
-- --------------------------------------------------------------------
CREATE TABLE assessment_skills (
    skill_id VARCHAR(64) PRIMARY KEY,
    version_id VARCHAR(64) NOT NULL REFERENCES assessment_versions(version_id) ON DELETE CASCADE,
    skill_name VARCHAR(255) NOT NULL,
    status VARCHAR(64) NOT NULL, -- 'demonstrated', 'partially_demonstrated', 'not_demonstrated_in_scope'
    reasoning TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_skills_version_status ON assessment_skills(version_id, status);

-- --------------------------------------------------------------------
-- 7. EVIDENCE_PROOFS TABLE (Line-by-Line Code Snippets & Deep Links)
-- Normalization: 3NF (evidence_id -> skill_id, file_path, line_number, excerpt, github_url)
-- --------------------------------------------------------------------
CREATE TABLE evidence_proofs (
    evidence_id VARCHAR(64) PRIMARY KEY,
    skill_id VARCHAR(64) NOT NULL REFERENCES assessment_skills(skill_id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    line_number INT,
    code_excerpt TEXT NOT NULL,
    github_url TEXT NOT NULL,
    explanation TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_evidence_skill_id ON evidence_proofs(skill_id);

-- --------------------------------------------------------------------
-- 8. TRACKED_REPOSITORIES TABLE (Background Git Monitoring Daemon)
-- --------------------------------------------------------------------
CREATE TABLE tracked_repositories (
    tracking_id VARCHAR(64) PRIMARY KEY,
    analysis_id VARCHAR(64) NOT NULL UNIQUE REFERENCES analyses(analysis_id) ON DELETE CASCADE,
    user_id VARCHAR(64) NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    repo_url TEXT NOT NULL,
    current_commit_sha VARCHAR(64) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    poll_interval_minutes INT DEFAULT 5,
    last_polled_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_tracked_user ON tracked_repositories(user_id, is_active);

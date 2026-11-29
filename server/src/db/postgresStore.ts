import { Pool, PoolConfig } from 'pg';
import { DataStore } from './store';
import {
  Analysis,
  AssessmentVersion,
  JobSource,
  PollRun,
  TrackedRepository,
  UserRecord,
} from '../models/types';

export class PostgresStore implements DataStore {
  private pool: Pool;
  private initialized = false;

  constructor(connectionString?: string) {
    const connStr = connectionString || process.env.DATABASE_URL;
    if (!connStr) {
      throw new Error('DATABASE_URL is not set for PostgresStore');
    }

    const config: PoolConfig = {
      connectionString: connStr,
      ssl: connStr.includes('localhost') || connStr.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    };

    this.pool = new Pool(config);
  }

  public async ensureInitialized(): Promise<void> {
    if (this.initialized) return;

    const createTablesQuery = `
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(64) PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT DEFAULT 'Full Stack Developer',
        target_roles JSONB DEFAULT '[]'::jsonb,
        github_username TEXT DEFAULT '',
        bio TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));

      CREATE TABLE IF NOT EXISTS jobs (
        id VARCHAR(64) PRIMARY KEY,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS analyses (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        repository_url TEXT NOT NULL,
        repository_owner TEXT NOT NULL,
        repository_name TEXT NOT NULL,
        current_version INT DEFAULT 1,
        latest_commit_sha TEXT NOT NULL,
        status TEXT NOT NULL,
        error_message TEXT,
        job_source JSONB NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_analyses_user ON analyses (user_id);

      CREATE TABLE IF NOT EXISTS assessment_versions (
        id VARCHAR(64) PRIMARY KEY,
        analysis_id VARCHAR(64) NOT NULL,
        version INT NOT NULL,
        commit_sha TEXT NOT NULL,
        assessments JSONB NOT NULL,
        recommendations JSONB DEFAULT '[]'::jsonb,
        assessment_engine TEXT DEFAULT 'gemini',
        model_used TEXT DEFAULT 'gemini-3.5-flash',
        stage_durations JSONB,
        trigger TEXT DEFAULT 'initial',
        changed_files JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_assessment_versions_analysis ON assessment_versions (analysis_id, version);

      CREATE TABLE IF NOT EXISTS tracked_repositories (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(64) NOT NULL,
        analysis_id VARCHAR(64) NOT NULL,
        repository_url TEXT NOT NULL,
        owner TEXT NOT NULL,
        repo TEXT NOT NULL,
        last_known_sha TEXT NOT NULL,
        last_assessed_sha TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        poll_interval_minutes INT DEFAULT 5,
        consecutive_errors INT DEFAULT 0,
        last_poll_at TIMESTAMPTZ,
        last_error TEXT,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_tracked_user ON tracked_repositories (user_id);

      CREATE TABLE IF NOT EXISTS poll_runs (
        id VARCHAR(64) PRIMARY KEY,
        tracking_id VARCHAR(64) NOT NULL,
        status TEXT NOT NULL,
        started_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        completed_at TIMESTAMPTZ,
        previous_sha TEXT,
        current_sha TEXT,
        changed_files JSONB DEFAULT '[]'::jsonb,
        error TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_poll_runs_tracking ON poll_runs (tracking_id);
    `;

    try {
      await this.pool.query(createTablesQuery);
      this.initialized = true;
      console.log('✅ PostgreSQL / Supabase tables verified & ready.');
    } catch (err: any) {
      console.error('❌ Failed to initialize PostgreSQL tables:', err.message);
      throw err;
    }
  }

  // --- Users ---
  async saveUser(user: UserRecord): Promise<void> {
    await this.ensureInitialized();
    const query = `
      INSERT INTO users (id, name, email, password_hash, role, target_roles, github_username, bio, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        email = EXCLUDED.email,
        password_hash = EXCLUDED.password_hash,
        role = EXCLUDED.role,
        target_roles = EXCLUDED.target_roles,
        github_username = EXCLUDED.github_username,
        bio = EXCLUDED.bio,
        updated_at = EXCLUDED.updated_at;
    `;
    const now = new Date().toISOString();
    await this.pool.query(query, [
      user.id,
      user.name,
      user.email.toLowerCase().trim(),
      user.passwordHash,
      user.role || 'Full Stack Developer',
      JSON.stringify(user.targetRoles || []),
      user.githubUsername || '',
      user.bio || '',
      user.createdAt || now,
      user.updatedAt || now,
    ]);
  }

  async getUser(id: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    const res = await this.pool.query('SELECT * FROM users WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    return this.mapUserRow(res.rows[0]);
  }

  async getUserByEmail(email: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    const clean = email.toLowerCase().trim();
    const res = await this.pool.query('SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1', [clean]);
    if (res.rows.length === 0) return null;
    return this.mapUserRow(res.rows[0]);
  }

  async getAllUsers(): Promise<UserRecord[]> {
    await this.ensureInitialized();
    const res = await this.pool.query('SELECT * FROM users ORDER BY created_at DESC');
    return res.rows.map(this.mapUserRow);
  }

  private mapUserRow(row: any): UserRecord {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role,
      targetRoles: Array.isArray(row.target_roles) ? row.target_roles : (typeof row.target_roles === 'string' ? JSON.parse(row.target_roles) : []),
      githubUsername: row.github_username || '',
      bio: row.bio || '',
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : undefined,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    };
  }

  // --- Jobs ---
  async saveJobSource(id: string, job: JobSource): Promise<void> {
    await this.ensureInitialized();
    const query = `
      INSERT INTO jobs (id, data, created_at)
      VALUES ($1, $2, $3)
      ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data;
    `;
    await this.pool.query(query, [id, JSON.stringify(job), new Date().toISOString()]);
  }

  async getJobSource(id: string): Promise<JobSource | null> {
    await this.ensureInitialized();
    const res = await this.pool.query('SELECT data FROM jobs WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    return typeof res.rows[0].data === 'string' ? JSON.parse(res.rows[0].data) : res.rows[0].data;
  }

  // --- Analyses ---
  async saveAnalysis(analysis: Analysis): Promise<void> {
    await this.ensureInitialized();
    const query = `
      INSERT INTO analyses (id, user_id, repository_url, repository_owner, repository_name, current_version, latest_commit_sha, status, error_message, job_source, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        current_version = EXCLUDED.current_version,
        latest_commit_sha = EXCLUDED.latest_commit_sha,
        status = EXCLUDED.status,
        error_message = EXCLUDED.error_message,
        job_source = EXCLUDED.job_source,
        updated_at = EXCLUDED.updated_at;
    `;
    await this.pool.query(query, [
      analysis.id,
      analysis.userId || '',
      analysis.repositoryUrl,
      analysis.repositoryOwner,
      analysis.repositoryName,
      analysis.currentVersion,
      analysis.latestCommitSha,
      analysis.status,
      analysis.errorMessage || null,
      JSON.stringify(analysis.jobSource),
      analysis.createdAt,
      analysis.updatedAt,
    ]);
  }

  async getAnalysis(id: string): Promise<Analysis | null> {
    await this.ensureInitialized();
    const res = await this.pool.query('SELECT * FROM analyses WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    return this.mapAnalysisRow(res.rows[0]);
  }

  async getAllAnalyses(userId?: string): Promise<Analysis[]> {
    await this.ensureInitialized();
    let query = 'SELECT * FROM analyses';
    const params: any[] = [];
    if (userId) {
      query += ' WHERE user_id = $1';
      params.push(userId);
    }
    query += ' ORDER BY created_at DESC';
    const res = await this.pool.query(query, params);
    return res.rows.map(this.mapAnalysisRow);
  }

  async updateAnalysis(id: string, updates: Partial<Analysis>): Promise<void> {
    await this.ensureInitialized();
    const existing = await this.getAnalysis(id);
    if (!existing) return;
    const merged: Analysis = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    await this.saveAnalysis(merged);
  }

  async deleteAnalysis(id: string): Promise<void> {
    await this.ensureInitialized();
    await this.pool.query('DELETE FROM analyses WHERE id = $1', [id]);
  }

  private mapAnalysisRow(row: any): Analysis {
    return {
      id: row.id,
      userId: row.user_id,
      repositoryUrl: row.repository_url,
      repositoryOwner: row.repository_owner,
      repositoryName: row.repository_name,
      currentVersion: row.current_version,
      latestCommitSha: row.latest_commit_sha,
      status: row.status,
      errorMessage: row.error_message || undefined,
      jobSource: typeof row.job_source === 'string' ? JSON.parse(row.job_source) : row.job_source,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  // --- Assessment Versions ---
  async saveAssessmentVersion(version: AssessmentVersion): Promise<void> {
    await this.ensureInitialized();
    const query = `
      INSERT INTO assessment_versions (id, analysis_id, version, commit_sha, assessments, recommendations, assessment_engine, model_used, stage_durations, trigger, changed_files, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      ON CONFLICT (id) DO UPDATE SET
        assessments = EXCLUDED.assessments,
        recommendations = EXCLUDED.recommendations,
        stage_durations = EXCLUDED.stage_durations;
    `;
    await this.pool.query(query, [
      version.id,
      version.analysisId,
      version.version,
      version.commitSha,
      JSON.stringify(version.assessments || []),
      JSON.stringify(version.recommendations || []),
      version.assessmentEngine || 'gemini',
      version.modelUsed || 'gemini-3.5-flash',
      version.stageDurations ? JSON.stringify(version.stageDurations) : null,
      version.trigger || 'initial',
      JSON.stringify(version.changedFiles || []),
      version.createdAt,
    ]);
  }

  async getAssessmentVersions(analysisId: string): Promise<AssessmentVersion[]> {
    await this.ensureInitialized();
    const res = await this.pool.query(
      'SELECT * FROM assessment_versions WHERE analysis_id = $1 ORDER BY version ASC',
      [analysisId]
    );
    return res.rows.map(this.mapAssessmentRow);
  }

  async getLatestAssessmentVersion(analysisId: string): Promise<AssessmentVersion | null> {
    await this.ensureInitialized();
    const res = await this.pool.query(
      'SELECT * FROM assessment_versions WHERE analysis_id = $1 ORDER BY version DESC LIMIT 1',
      [analysisId]
    );
    if (res.rows.length === 0) return null;
    return this.mapAssessmentRow(res.rows[0]);
  }

  private mapAssessmentRow(row: any): AssessmentVersion {
    return {
      id: row.id,
      analysisId: row.analysis_id,
      version: row.version,
      commitSha: row.commit_sha,
      assessments: typeof row.assessments === 'string' ? JSON.parse(row.assessments) : row.assessments,
      recommendations: row.recommendations ? (typeof row.recommendations === 'string' ? JSON.parse(row.recommendations) : row.recommendations) : undefined,
      assessmentEngine: row.assessment_engine,
      modelUsed: row.model_used,
      stageDurations: row.stage_durations ? (typeof row.stage_durations === 'string' ? JSON.parse(row.stage_durations) : row.stage_durations) : undefined,
      trigger: row.trigger,
      changedFiles: row.changed_files ? (typeof row.changed_files === 'string' ? JSON.parse(row.changed_files) : row.changed_files) : undefined,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  // --- Tracked Repositories ---
  async saveTrackedRepo(repo: TrackedRepository): Promise<void> {
    await this.ensureInitialized();
    const query = `
      INSERT INTO tracked_repositories (id, user_id, analysis_id, repository_url, owner, repo, last_known_sha, last_assessed_sha, status, poll_interval_minutes, consecutive_errors, last_poll_at, last_error, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      ON CONFLICT (id) DO UPDATE SET
        last_known_sha = EXCLUDED.last_known_sha,
        last_assessed_sha = EXCLUDED.last_assessed_sha,
        status = EXCLUDED.status,
        last_poll_at = EXCLUDED.last_poll_at,
        last_error = EXCLUDED.last_error,
        consecutive_errors = EXCLUDED.consecutive_errors,
        updated_at = EXCLUDED.updated_at;
    `;
    await this.pool.query(query, [
      repo.id,
      repo.userId || '',
      repo.analysisId,
      repo.repositoryUrl,
      repo.owner,
      repo.repo,
      repo.lastKnownSha,
      repo.lastAssessedSha,
      repo.status,
      repo.pollIntervalMinutes,
      repo.consecutiveErrors || 0,
      repo.lastPollAt || null,
      repo.lastError || null,
      repo.createdAt,
      repo.updatedAt,
    ]);
  }

  async getTrackedRepo(id: string): Promise<TrackedRepository | null> {
    await this.ensureInitialized();
    const res = await this.pool.query('SELECT * FROM tracked_repositories WHERE id = $1', [id]);
    if (res.rows.length === 0) return null;
    return this.mapTrackedRow(res.rows[0]);
  }

  async getTrackedRepoByAnalysisId(analysisId: string): Promise<TrackedRepository | null> {
    await this.ensureInitialized();
    const res = await this.pool.query('SELECT * FROM tracked_repositories WHERE analysis_id = $1 LIMIT 1', [analysisId]);
    if (res.rows.length === 0) return null;
    return this.mapTrackedRow(res.rows[0]);
  }

  async getActiveTrackedRepos(userId?: string): Promise<TrackedRepository[]> {
    await this.ensureInitialized();
    let query = "SELECT * FROM tracked_repositories WHERE status = 'active'";
    const params: any[] = [];
    if (userId) {
      query += ' AND user_id = $1';
      params.push(userId);
    }
    const res = await this.pool.query(query, params);
    return res.rows.map(this.mapTrackedRow);
  }

  async updateTrackedRepo(id: string, updates: Partial<TrackedRepository>): Promise<void> {
    await this.ensureInitialized();
    const existing = await this.getTrackedRepo(id);
    if (!existing) return;
    const merged: TrackedRepository = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    await this.saveTrackedRepo(merged);
  }

  private mapTrackedRow(row: any): TrackedRepository {
    return {
      id: row.id,
      userId: row.user_id,
      analysisId: row.analysis_id,
      repositoryUrl: row.repository_url,
      owner: row.owner,
      repo: row.repo,
      lastKnownSha: row.last_known_sha,
      lastAssessedSha: row.last_assessed_sha,
      status: row.status,
      pollIntervalMinutes: row.poll_interval_minutes,
      consecutiveErrors: row.consecutive_errors,
      lastPollAt: row.last_poll_at ? new Date(row.last_poll_at).toISOString() : undefined,
      lastError: row.last_error || undefined,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  // --- Poll Runs ---
  async savePollRun(run: PollRun): Promise<void> {
    await this.ensureInitialized();
    const query = `
      INSERT INTO poll_runs (id, tracking_id, status, started_at, completed_at, previous_sha, current_sha, changed_files, error)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      ON CONFLICT (id) DO NOTHING;
    `;
    await this.pool.query(query, [
      run.id,
      run.trackingId,
      run.status,
      run.startedAt,
      run.completedAt || null,
      run.previousSha || null,
      run.currentSha || null,
      JSON.stringify(run.changedFiles || []),
      run.error || null,
    ]);
  }

  async getPollRuns(trackingId: string): Promise<PollRun[]> {
    await this.ensureInitialized();
    const res = await this.pool.query(
      'SELECT * FROM poll_runs WHERE tracking_id = $1 ORDER BY started_at DESC LIMIT 50',
      [trackingId]
    );
    return res.rows.map((row) => ({
      id: row.id,
      trackingId: row.tracking_id,
      status: row.status,
      startedAt: new Date(row.started_at).toISOString(),
      completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : undefined,
      previousSha: row.previous_sha || undefined,
      currentSha: row.current_sha || undefined,
      changedFiles: row.changed_files ? (typeof row.changed_files === 'string' ? JSON.parse(row.changed_files) : row.changed_files) : undefined,
      error: row.error || undefined,
    }));
  }
}

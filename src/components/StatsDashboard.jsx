import React, { useState, useEffect } from 'react';

// Fallback Anime Avatar (Goku Ultra Instinct)
const GOKU_FALLBACK = "https://encrypted-tbn3.gstatic.com/licensed-image?q=tbn:ANd9GcT6JuIpZuPR0MlkSuM6ftmcCbHrMMtBQIXT1GrU6sYPhk_hW5KmRfN0G43jKDkDssiTXoDkmQNvHMR8xgs";
const GITHUB_PROFILE_SNAPSHOT = {
  login: 'sakib-011',
  name: 'Sakib',
  avatar_url: 'https://github.com/sakib-011.png',
  bio: 'Never compare yourself to others. You are unique and your journey is your own.',
  public_repos: 38,
  followers: 8,
  following: 3,
  html_url: 'https://github.com/sakib-011'
};

const createEmptyGrid = (weeks = 30) => Array.from({ length: 7 }, () => Array(weeks).fill(0));

const buildActivityGrid = (counts) => {
  const grid = createEmptyGrid();
  const today = new Date();
  const currentWeekStart = new Date(Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate() - today.getUTCDay()
  ));

  for (let col = 0; col < 30; col++) {
    for (let row = 0; row < 7; row++) {
      const date = new Date(currentWeekStart);
      date.setUTCDate(currentWeekStart.getUTCDate() - (29 - col) * 7 + row);
      const dateStr = date.toISOString().slice(0, 10);
      grid[row][col] = counts[dateStr] || 0;
    }
  }

  return grid;
};

const buildGitHubGridFromContributions = (contributions) => {
  const weeks = 53;
  const grid = createEmptyGrid(weeks);
  if (contributions.length === 0) return grid;

  const firstDate = new Date(`${contributions[0].date}T00:00:00Z`);
  const firstWeekStart = new Date(Date.UTC(
    firstDate.getUTCFullYear(),
    firstDate.getUTCMonth(),
    firstDate.getUTCDate() - firstDate.getUTCDay()
  ));

  contributions.forEach(({ date: dateString, count }) => {
    const date = new Date(`${dateString}T00:00:00Z`);
    const week = Math.floor((date.getTime() - firstWeekStart.getTime()) / (7 * 24 * 60 * 60 * 1000));
    if (week >= 0 && week < weeks) {
      grid[date.getUTCDay()][week] = Number(count) || 0;
    }
  });

  return grid;
};

const buildCodeforcesGridFromSubmissions = (submissions) => {
  const solvedByDate = {};
  submissions.forEach(submission => {
    if (submission.verdict !== 'OK' || !submission.problem) return;

    const date = new Date(submission.creationTimeSeconds * 1000).toISOString().slice(0, 10);
    const problemId = `${submission.problem.contestId || ''}-${submission.problem.index || submission.problem.name}`;
    solvedByDate[date] ||= new Set();
    solvedByDate[date].add(problemId);
  });

  const counts = Object.fromEntries(
    Object.entries(solvedByDate).map(([date, solved]) => [date, solved.size])
  );
  return buildActivityGrid(counts);
};

export default function StatsDashboard({ isDark = true }) {
  const [ghUser, setGhUser] = useState('sakib-011');
  const [cfUser, setCfUser] = useState('sakib_001');
  const [refreshKey, setRefreshKey] = useState(0);
  
  const [ghLoading, setGhLoading] = useState(true);
  const [cfLoading, setCfLoading] = useState(true);
  const [ghError, setGhError] = useState('');
  const [cfError, setCfError] = useState('');

  const [ghData, setGhData] = useState(null);
  const [ghGrid, setGhGrid] = useState(createEmptyGrid(53));
  const [ghContributionTotal, setGhContributionTotal] = useState(null);
  const [cfGrid, setCfGrid] = useState(createEmptyGrid());

  const [cfData, setCfData] = useState(null);

  const theme = {
    bg: isDark ? '#0d1117' : '#f6f8fa',
    cardBg: isDark ? '#161b22' : '#ffffff',
    textMain: isDark ? '#c9d1d9' : '#24292f',
    textMuted: isDark ? '#8b949e' : '#57606a',
    border: isDark ? '#30363d' : '#d0d7de',
    accent: isDark ? '#58a6ff' : '#0969da',
    cfYellow: isDark ? '#ffd700' : '#d09f00',
    gridEmpty: isDark ? '#161b22' : '#ebedf0',
    gridL1: isDark ? '#0e4429' : '#9be9a8',
    gridL2: isDark ? '#006d32' : '#40c463',
    gridL3: isDark ? '#26a641' : '#30a14e',
    gridL4: isDark ? '#39d353' : '#216e39',
    title: isDark ? '#ffffff' : '#000000',
    inputBg: isDark ? '#0d1117' : '#ffffff',
  };

  const fetchGitHub = async (username, isActive) => {
    if (!username || !username.trim()) {
      if (isActive) {
        setGhData(null);
        setGhGrid(createEmptyGrid(53));
        setGhContributionTotal(null);
        setGhError('');
        setGhLoading(false);
      }
      return;
    }
    setGhLoading(true);
    setGhData(null);
    setGhGrid(createEmptyGrid(53));
    setGhContributionTotal(null);
    setGhError(''); 
    try {
      const trimmedUsername = username.trim();
      const encodedUsername = encodeURIComponent(trimmedUsername);
      const [profileResult, contributionsResult] = await Promise.allSettled([
        fetch(`https://api.github.com/users/${encodedUsername}`, { cache: 'no-store' }),
        fetch(`https://github-contributions-api.jogruber.de/v4/${encodedUsername}?y=last`, { cache: 'no-store' })
      ]);

      const profileRes = profileResult.status === 'fulfilled' ? profileResult.value : null;
      const isDefaultProfile = trimmedUsername.toLowerCase() === GITHUB_PROFILE_SNAPSHOT.login;
      let profileData;
      const warnings = [];

      if (profileRes?.ok) {
        profileData = await profileRes.json();
      } else if (isDefaultProfile && (profileRes?.status === 403 || profileRes?.status === 429)) {
        profileData = GITHUB_PROFILE_SNAPSHOT;
        warnings.push('GitHub API rate limit reached. Showing saved profile stats.');
      } else if (profileResult.status === 'rejected') {
        throw profileResult.reason;
      } else if (profileRes?.status === 403 || profileRes?.status === 429) {
        throw new Error('Rate Limit Exceeded');
      } else if (profileRes?.status === 404) {
        throw new Error('User Not Found');
      } else {
        throw new Error(`Request failed (${profileRes?.status || 'unknown'})`);
      }

      if (isActive) {
        setGhData(profileData);
        const contributionsRes = contributionsResult.status === 'fulfilled'
          ? contributionsResult.value
          : null;

        if (contributionsRes?.ok) {
          const contributionData = await contributionsRes.json();
          if (!Array.isArray(contributionData.contributions)) {
            throw new Error('Public contribution data is unavailable');
          }
          setGhGrid(buildGitHubGridFromContributions(contributionData.contributions));
          setGhContributionTotal(contributionData.total?.lastYear ?? null);
        } else {
          warnings.push('The public contribution calendar could not be loaded.');
        }
        setGhError(warnings.join(' '));
      }
    } catch (e) {
      if (isActive) {
        setGhError(`GitHub sync failed (${e.message}).`);
      }
    } finally {
      if (isActive) setGhLoading(false);
    }
  };

  const fetchCodeforces = async (handle, isActive) => {
    if (!handle || !handle.trim()) {
      if (isActive) {
        setCfData(null);
        setCfGrid(createEmptyGrid());
        setCfError('');
        setCfLoading(false);
      }
      return;
    }
    setCfLoading(true);
    setCfData(null);
    setCfGrid(createEmptyGrid());
    setCfError('');
    try {
      const encodedHandle = encodeURIComponent(handle.trim());
      const [profileResponse, submissionsResponse] = await Promise.all([
        fetch(`https://codeforces.com/api/user.info?handles=${encodedHandle}`, { cache: 'no-store' }),
        fetch(`https://codeforces.com/api/user.status?handle=${encodedHandle}&from=1&count=1000`, { cache: 'no-store' })
      ]);
      if (!profileResponse.ok) throw new Error(`Profile request failed (${profileResponse.status})`);
      const profile = await profileResponse.json();
      if (profile.status !== 'OK' || !profile.result?.[0]) throw new Error('Handle not found');
      if (isActive) setCfData(profile.result[0]);

      if (!submissionsResponse.ok) throw new Error(`Submissions request failed (${submissionsResponse.status})`);
      const submissions = await submissionsResponse.json();
      if (submissions.status !== 'OK' || !Array.isArray(submissions.result)) {
        throw new Error('Submissions could not be loaded');
      }
      if (isActive) {
        setCfGrid(buildCodeforcesGridFromSubmissions(submissions.result));
      }
    } catch (e) {
      if (isActive) {
        setCfError(`Codeforces sync failed (${e.message}).`);
      }
    } finally {
      if (isActive) setCfLoading(false);
    }
  };

  useEffect(() => {
    let isActive = true;
    const delayDebounceFn = setTimeout(() => { fetchGitHub(ghUser, isActive); }, 600); 
    return () => { isActive = false; clearTimeout(delayDebounceFn); };
  }, [ghUser, refreshKey]);

  useEffect(() => {
    let isActive = true;
    const delayDebounceFn = setTimeout(() => { fetchCodeforces(cfUser, isActive); }, 600);
    return () => { isActive = false; clearTimeout(delayDebounceFn); };
  }, [cfUser, refreshKey]);

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const getCfRankColor = (rank) => {
    if (!rank) return theme.textMuted;
    const r = rank.toLowerCase();
    if (r.includes('legendary') || r.includes('grandmaster') || r.includes('master')) {
      if (r.includes('candidate')) return '#aa00aa'; 
      if (r.includes('legendary')) return '#ff0000'; 
      return '#ff8c00'; 
    }
    if (r.includes('expert')) return '#0000ff'; 
    if (r.includes('specialist')) return '#03a89e'; 
    if (r.includes('pupil')) return '#008000'; 
    return theme.textMuted; 
  };

  const renderCfHandle = (handle, rank) => {
    if (!handle) return 'N/A';
    if (rank && rank.toLowerCase().includes('legendary')) {
      return (
        <span>
          <span style={{ color: 'inherit', fontWeight: 'bold' }}>{handle[0]}</span>
          <span style={{ color: '#ff0000' }}>{handle.slice(1)}</span>
        </span>
      );
    }
    return <span style={{ color: getCfRankColor(rank) }}>{handle}</span>;
  };

  return (
    <section id="dashboard" className="dashboard-section" style={{ 
      backgroundColor: theme.bg, 
      padding: 'max(4vw, 20px) 20px', 
      minHeight: '100vh', 
      color: theme.textMain, 
      fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif', 
      transition: 'background-color 0.3s ease, color 0.3s ease',
      boxSizing: 'border-box'
    }}>
      <div className="container" style={{ maxWidth: '1200px', margin: '0 auto', width: '100%' }}>
        <h2 className="section-title" style={{ textAlign: 'center', color: theme.title, marginBottom: '10px', fontSize: 'clamp(24px, 5vw, 32px)' }}>Developer Stack Boards</h2>
        <p className="section-subtitle" style={{ textAlign: 'center', color: theme.textMuted, marginBottom: '40px', fontSize: 'clamp(14px, 3vw, 16px)' }}>
          Real-time analytics boards synced with GitHub and Codeforces.
        </p>

        {/* Dynamic Input Form */}
        <div className="sync-form premium-card" style={{ 
          backgroundColor: theme.cardBg, 
          padding: '20px', 
          borderRadius: '12px', 
          marginBottom: '40px', 
          border: `1px solid ${theme.border}`, 
          transition: 'all 0.3s ease' 
        }}>
          <div className="sync-inputs" style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
            <div className="sync-input-group" style={{ flex: '1 1 min(100%, 250px)' }}>
              <label htmlFor="gh-input" style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '600', color: theme.textMain }}>GitHub Username</label>
              <input 
                id="gh-input"
                type="text" 
                value={ghUser} 
                onChange={(e) => setGhUser(e.target.value)} 
                placeholder="Search a user (e.g. sakib-011)"
                style={{ width: '100%', padding: '10px', borderRadius: '6px', border: `1px solid ${theme.border}`, backgroundColor: theme.inputBg, color: theme.textMain, boxSizing: 'border-box' }}
              />
            </div>
            <div className="sync-input-group" style={{ flex: '1 1 min(100%, 250px)' }}>
              <label htmlFor="cf-input" style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: '600', color: theme.textMain }}>Codeforces Handle</label>
              <input 
                id="cf-input"
                type="text" 
                value={cfUser} 
                onChange={(e) => setCfUser(e.target.value)} 
                placeholder="Search a handle (e.g. sakib_001)"
                style={{ width: '100%', padding: '10px', borderRadius: '6px', border: `1px solid ${theme.border}`, backgroundColor: theme.inputBg, color: theme.textMain, boxSizing: 'border-box' }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRefreshKey(key => key + 1)}
            disabled={ghLoading || cfLoading}
            style={{ marginTop: '16px', padding: '9px 14px', borderRadius: '6px', border: `1px solid ${theme.border}`, backgroundColor: theme.inputBg, color: theme.accent, cursor: ghLoading || cfLoading ? 'wait' : 'pointer' }}
          >
            {ghLoading || cfLoading ? 'Syncing stats...' : 'Refresh stats'}
          </button>
        </div>

        {/* Boards Grid */}
        <div className="boards-grid" style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', 
          gap: '30px' 
        }}>
          
          {/* GitHub Stack Board */}
          <div className="board-card premium-card" style={{ backgroundColor: theme.cardBg, borderRadius: '12px', border: `1px solid ${theme.border}`, overflow: 'hidden', transition: 'all 0.3s ease', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '20px', borderBottom: `1px solid ${theme.border}`, flex: '1' }}>
              {ghLoading && <div style={{ color: theme.accent, marginBottom: '10px', fontSize: '14px' }}>Syncing GitHub...</div>}
              {ghError && <div style={{ color: '#f85149', marginBottom: '10px', fontSize: '14px' }}>{ghError}</div>}
              
              <div className="board-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2ea043" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"></path>
                    <path d="M9 18c-4.51 2-5-2-7-2"></path>
                  </svg>
                  <h3 style={{ margin: 0, color: theme.title, fontSize: '18px' }}>GitHub Stack</h3>
                </div>
                <a href={ghData?.html_url || `https://github.com/${ghUser.trim()}`} target="_blank" rel="noopener noreferrer" style={{ color: theme.accent, textDecoration: 'none', fontSize: '14px', whiteSpace: 'nowrap' }}>
                  View Profile
                </a>
              </div>

              {ghData ? (
                <>
                  <div className="profile-summary" style={{ display: 'flex', alignItems: 'flex-start', gap: '15px', marginBottom: '20px' }}>
                    <img
                      src={ghData.avatar_url || GOKU_FALLBACK}
                      alt={ghData.name || ghData.login}
                      style={{ width: '64px', height: '64px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                      onError={(e) => { e.target.src = GOKU_FALLBACK; }}
                    />
                    <div style={{ wordBreak: 'break-word' }}>
                      <h4 style={{ margin: '0 0 4px 0', color: theme.title, fontSize: 'clamp(16px, 4vw, 18px)' }}>{ghData.name || ghData.login}</h4>
                      <p style={{ margin: '0 0 8px 0', color: theme.textMuted, fontSize: '14px' }}>@{ghData.login}</p>
                      <p style={{ margin: 0, fontSize: '13px', lineHeight: '1.4', color: theme.textMain }}>{ghData.bio || 'No biography available.'}</p>
                    </div>
                  </div>

                  <div className="profile-stats" style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', borderTop: `1px solid ${theme.border}`, paddingTop: '15px' }}>
                    <div style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{ fontWeight: 'bold', color: theme.title, fontSize: '18px' }}>{ghData.public_repos}</div>
                      <div style={{ color: theme.textMuted, fontSize: '12px' }}>Repos</div>
                    </div>
                    <div style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{ fontWeight: 'bold', color: theme.title, fontSize: '18px' }}>
                        {ghData.followers >= 1000 ? `${(ghData.followers/1000).toFixed(1)}k` : ghData.followers}
                      </div>
                      <div style={{ color: theme.textMuted, fontSize: '12px' }}>Followers</div>
                    </div>
                    <div style={{ textAlign: 'center', flex: 1 }}>
                      <div style={{ fontWeight: 'bold', color: theme.title, fontSize: '18px' }}>{ghData.following}</div>
                      <div style={{ color: theme.textMuted, fontSize: '12px' }}>Following</div>
                    </div>
                  </div>
                </>
              ) : (
                <p style={{ color: theme.textMuted, fontSize: '14px' }}>
                  {ghLoading ? 'Loading GitHub profile...' : 'GitHub profile data is unavailable.'}
                </p>
              )}
            </div>

            <div className="contrib-section" style={{ padding: '20px', width: '100%', boxSizing: 'border-box' }}>
              <h4 style={{ margin: '0 0 15px 0', fontSize: '14px', color: theme.title }}>
                Public Contributions{ghContributionTotal != null ? ` (${ghContributionTotal} in the last year)` : ''}
              </h4>
              
              {/* Force Full Stack To Fit Horizontally */}
              <div style={{ display: 'flex', gap: 'min(8px, 2vw)', width: '100%' }}>
                {/* Y-Axis Days Label */}
                <div style={{ display: 'grid', gridTemplateRows: 'repeat(7, 10px)', gap: '2px', color: theme.textMuted, flexShrink: 0 }}>
                  {days.map((d, i) => (
                    <span key={i} style={{ display: 'flex', alignItems: 'center', fontSize: '9px' }}>
                      {d}
                    </span>
                  ))}
                </div>
                
                {/* Grid Cells Wrapper - minmax(0, 1fr) strictly forces it to fit without scrolling */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(53, 7px)', gridTemplateRows: 'repeat(7, 10px)', gap: '2px 1px', flex: 1, minWidth: 0, width: '100%', overflowX: 'auto' }}>
                  {ghGrid.map((row, rIdx) => (
                    <React.Fragment key={rIdx}>
                      {row.map((commits, cIdx) => {
                        let bg = theme.gridEmpty;
                        if (commits === 1) bg = theme.gridL1;
                        else if (commits === 2) bg = theme.gridL2;
                        else if (commits === 3) bg = theme.gridL3;
                        else if (commits >= 4) bg = theme.gridL4;
                        
                        return (
                          <div 
                            key={`${rIdx}-${cIdx}`} 
                            style={{ 
                              width: '7px',
                              height: '7px',
                              alignSelf: 'center',
                              backgroundColor: bg, 
                              borderRadius: '2px', 
                              gridRow: rIdx + 1, 
                              gridColumn: cIdx + 1, 
                              transition: 'background-color 0.3s ease' 
                            }}
                            title={`${commits} contributions`}
                          ></div>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Codeforces Stack Board */}
          <div className="board-card premium-card" style={{ backgroundColor: theme.cardBg, borderRadius: '12px', border: `1px solid ${theme.border}`, padding: '20px', display: 'flex', flexDirection: 'column', transition: 'all 0.3s ease' }}>
            {cfLoading && <div style={{ color: theme.cfYellow, marginBottom: '10px', fontSize: '14px' }}>Syncing Codeforces...</div>}
            {cfError && <div style={{ color: '#f85149', marginBottom: '10px', fontSize: '14px' }}>{cfError}</div>}

            <div className="board-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={theme.cfYellow} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2v20"></path>
                  <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path>
                </svg>
                <h3 style={{ margin: 0, color: theme.title, fontSize: '18px' }}>Codeforces Stack</h3>
              </div>
              <a href={`https://codeforces.com/profile/${cfData?.handle || cfUser.trim()}`} target="_blank" rel="noopener noreferrer" style={{ color: theme.accent, textDecoration: 'none', fontSize: '14px', whiteSpace: 'nowrap' }}>
                View Profile
              </a>
            </div>

            {cfData ? (
              <>
                <div className="profile-summary" style={{ display: 'flex', alignItems: 'flex-start', gap: '15px', marginBottom: '20px', flex: '1' }}>
                  <img
                    src={cfData.titlePhoto || cfData.avatar || GOKU_FALLBACK}
                    alt={cfData.handle}
                    style={{ width: '64px', height: '64px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                    onError={(e) => { e.target.src = GOKU_FALLBACK; }}
                  />
                  <div style={{ wordBreak: 'break-word' }}>
                    <h4 style={{ margin: '0 0 4px 0', fontSize: 'clamp(16px, 4vw, 18px)', color: theme.title }}>
                      {renderCfHandle(cfData.handle, cfData.rank)}
                    </h4>
                    <p style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: 'bold', color: getCfRankColor(cfData.rank) }}>
                      {cfData.rank ? cfData.rank.toUpperCase() : 'UNRATED'}
                    </p>
                    <p style={{ margin: 0, fontSize: '13px', color: theme.textMain }}>
                      {cfData.organization || 'Competitive programmer'}
                    </p>
                  </div>
                </div>

                <div className="profile-stats" style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', borderTop: `1px solid ${theme.border}`, paddingTop: '15px', marginBottom: '20px' }}>
                  <div style={{ textAlign: 'center', flex: 1 }}>
                    <div style={{ fontWeight: 'bold', fontSize: '18px', color: getCfRankColor(cfData.rank) }}>
                      {cfData.rating ?? 'N/A'}
                    </div>
                    <div style={{ color: theme.textMuted, fontSize: '12px' }}>Rating</div>
                  </div>
                  <div style={{ textAlign: 'center', flex: 1 }}>
                    <div style={{ fontWeight: 'bold', fontSize: '18px', color: getCfRankColor(cfData.maxRank) }}>
                      {cfData.maxRating ?? 'N/A'}
                    </div>
                    <div style={{ color: theme.textMuted, fontSize: '12px' }}>Max Rating</div>
                  </div>
                  <div style={{ textAlign: 'center', flex: 1 }}>
                    <div style={{ fontWeight: 'bold', color: theme.title, fontSize: '18px' }}>{cfData.contribution ?? 0}</div>
                    <div style={{ color: theme.textMuted, fontSize: '12px' }}>Contribution</div>
                  </div>
                </div>
              </>
            ) : (
              <p style={{ color: theme.textMuted, fontSize: '14px' }}>
                {cfLoading ? 'Loading Codeforces profile...' : 'Codeforces profile data is unavailable.'}
              </p>
            )}

            <div className="contrib-section" style={{ marginBottom: '20px', width: '100%', boxSizing: 'border-box' }}>
              <h4 style={{ margin: '0 0 15px 0', fontSize: '14px', color: theme.title }}>Solved Problems (Latest 1,000 Submissions)</h4>
              
              {/* Force Full Stack To Fit Horizontally */}
              <div style={{ display: 'flex', gap: 'min(8px, 2vw)', width: '100%' }}>
                {/* Y-Axis Days Label */}
                <div style={{ display: 'grid', gridTemplateRows: 'repeat(7, 1fr)', gap: 'clamp(1px, 0.5vw, 3px)', color: theme.textMuted }}>
                  {days.map((d, i) => (
                    <span key={i} style={{ display: 'flex', alignItems: 'center', fontSize: 'clamp(9px, 2vw, 11px)' }}>
                      {d}
                    </span>
                  ))}
                </div>
                
                {/* Grid Cells Wrapper - minmax(0, 1fr) strictly forces it to fit without scrolling */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(30, minmax(0, 1fr))', gap: 'clamp(1px, 0.5vw, 3px)', flex: 1, width: '100%' }}>
                  {cfGrid.map((row, rIdx) => (
                    <React.Fragment key={rIdx}>
                      {row.map((solves, cIdx) => {
                        let bg = theme.gridEmpty;
                        if (solves === 1) bg = theme.gridL1;
                        else if (solves === 2) bg = theme.gridL2;
                        else if (solves === 3) bg = theme.gridL3;
                        else if (solves >= 4) bg = theme.gridL4;
                        
                        return (
                          <div 
                            key={`${rIdx}-${cIdx}`} 
                            style={{ 
                              width: '100%', 
                              aspectRatio: '1 / 1', 
                              backgroundColor: bg, 
                              borderRadius: '2px', 
                              gridRow: rIdx + 1, 
                              gridColumn: cIdx + 1, 
                              transition: 'background-color 0.3s ease' 
                            }}
                            title={`${solves} problems solved`}
                          ></div>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            </div>

            <div className="cf-rank-progress">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '8px' }}>
                <span style={{ color: theme.textMuted }}>Rank Tier Progress</span>
                <span style={{ color: theme.cfYellow, fontWeight: 'bold' }}>{cfData?.rating != null ? `${cfData.rating} pts` : 'N/A'}</span>
              </div>
              <div style={{ width: '100%', height: '8px', backgroundColor: theme.gridEmpty, borderRadius: '4px', overflow: 'hidden' }}>
                <div 
                  style={{ 
                    height: '100%',
                    width: `${Math.min(100, Math.max(5, (cfData?.rating || 0) / 4000 * 100))}%`,
                    backgroundColor: getCfRankColor(cfData?.rank),
                    transition: 'width 0.5s ease-in-out'
                  }}
                ></div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </section>
  );
}
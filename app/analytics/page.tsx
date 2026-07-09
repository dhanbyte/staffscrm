'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '@/components/Navbar';
import { TrendingUp, Loader2, X, Clock, CheckCircle2 } from 'lucide-react';
import { loadLeaderboard, loadUserWorkLogs, loadUserCompletedTasks, loadAllWorkLogs } from '@/lib/data';
import LeaderboardTable from '@/components/LeaderboardTable';
import type { LeaderboardRow, WorkLog, Task } from '@/lib/types';
import { formatTime } from '@/lib/utils';
import { PieChart, Pie, Cell, Tooltip as RechartsTooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts';

type TimelineEvent = 
  | { type: 'log'; date: Date; data: WorkLog }
  | { type: 'task'; date: Date; data: Task };

export default function Analytics() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(true);
  
  const [selectedUser, setSelectedUser] = useState<LeaderboardRow | null>(null);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<'analytics' | 'seva_reports'>('analytics');
  const [allLogs, setAllLogs] = useState<WorkLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [timeFilter, setTimeFilter] = useState<'week' | 'month' | 'last_month' | 'all'>('month');
  
  // Timer State
  const [timeLeft, setTimeLeft] = useState<string>('');

  useEffect(() => {
    const checkAuth = () => {
      try {
        const userStr = localStorage.getItem('user');
        if (!userStr) {
          router.push('/auth/login');
        } else {
          setUser(JSON.parse(userStr));
        }
      } catch (error) {
        router.push('/auth/login');
      } finally {
        setLoading(false);
      }
    };
    checkAuth();
  }, [router]);

  useEffect(() => {
    if (!user) return;
    const fetchLeaderboard = async () => {
      try {
        const data = await loadLeaderboard();
        setLeaderboard(data);
      } catch (err) {
        console.error('Failed to load leaderboard:', err);
      } finally {
        setDataLoading(false);
      }
    };
    fetchLeaderboard();
  }, [user]);

  useEffect(() => {
    if (activeTab === 'seva_reports' && allLogs.length === 0) {
      setLoadingLogs(true);
      loadAllWorkLogs(180)
        .then(data => setAllLogs(data))
        .catch(err => console.error('Failed to load global work logs', err))
        .finally(() => setLoadingLogs(false));
    }
  }, [activeTab]);

  useEffect(() => {
    const updateTimer = () => {
      const now = new Date();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      const diffMs = midnight.getTime() - now.getTime();
      
      const hours = Math.floor(diffMs / (1000 * 60 * 60));
      const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diffMs % (1000 * 60)) / 1000);
      
      setTimeLeft(`${hours.toString().padStart(2, '0')}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`);
    };
    
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="animate-spin text-blue-500" size={32} />
      </div>
    );
  }

  if (!user) return null;

  const myRow = leaderboard.find(r => r.user_id === user.id);
  const totalAssigned = myRow ? myRow.tasks_assigned : 0;
  const totalCompleted = myRow ? myRow.tasks_completed : 0;
  const totalRemaining = myRow ? myRow.tasks_remaining : 0;
  const averageCompletionTime = myRow ? myRow.avg_completion_time : 0;

  const handleRowClick = async (row: LeaderboardRow) => {
    setSelectedUser(row);
    setLogsLoading(true);
    try {
      const [logs, completedTasks] = await Promise.all([
        loadUserWorkLogs(row.user_id),
        loadUserCompletedTasks(row.user_id)
      ]);
      
      const events: TimelineEvent[] = [
        ...logs.map(log => ({ type: 'log' as const, date: new Date(log.date), data: log })),
        ...completedTasks.map(task => ({ type: 'task' as const, date: new Date(task.completed_at || task.created_at), data: task }))
      ];
      
      events.sort((a, b) => b.date.getTime() - a.date.getTime());
      setTimeline(events);
    } catch (err) {
      console.error('Failed to load logs:', err);
    } finally {
      setLogsLoading(false);
    }
  };

  // Compute Monthly Stats
  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  
  const lastMonth = currentMonth === 0 ? 11 : currentMonth - 1;
  const lastMonthYear = currentMonth === 0 ? currentYear - 1 : currentYear;

  let thisMonthHours = 0;
  let lastMonthHours = 0;

  allLogs.forEach(log => {
    const logDate = new Date(log.date);
    if (logDate.getMonth() === currentMonth && logDate.getFullYear() === currentYear) {
      thisMonthHours += log.hours_worked;
    } else if (logDate.getMonth() === lastMonth && logDate.getFullYear() === lastMonthYear) {
      lastMonthHours += log.hours_worked;
    }
  });

  const percentChange = lastMonthHours === 0 
    ? (thisMonthHours > 0 ? 100 : 0) 
    : Math.round(((thisMonthHours - lastMonthHours) / lastMonthHours) * 100);

  // Compute filtered logs
  const today = new Date();
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - today.getDay());
  startOfWeek.setHours(0,0,0,0);
  
  const filteredLogs = allLogs.filter(log => {
    const d = new Date(log.date);
    if (timeFilter === 'all') return true;
    if (timeFilter === 'week') return d >= startOfWeek;
    if (timeFilter === 'month') return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    if (timeFilter === 'last_month') return d.getMonth() === lastMonth && d.getFullYear() === lastMonthYear;
    return true;
  });

  return (
    <>
      <Navbar />
      <main className="max-w-7xl mx-auto px-4 py-8 pb-20 md:pb-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Workspace Analytics</h1>
          <div className="flex bg-gray-100 p-1 rounded-xl">
            <button 
              onClick={() => setActiveTab('analytics')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${activeTab === 'analytics' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Team Analytics
            </button>
            <button 
              onClick={() => setActiveTab('seva_reports')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${activeTab === 'seva_reports' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              Daily Seva Reports
            </button>
          </div>
        </div>

        {activeTab === 'analytics' ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
            <p className="text-gray-500 text-xs font-bold uppercase tracking-wider">Total Tasks Assigned</p>
            <p className="text-3xl font-black text-gray-900 mt-2">{totalAssigned}</p>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
            <p className="text-green-500 text-xs font-bold uppercase tracking-wider">Completed Tasks</p>
            <p className="text-3xl font-black text-green-600 mt-2">{totalCompleted}</p>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
            <p className="text-amber-500 text-xs font-bold uppercase tracking-wider">Remaining</p>
            <p className="text-3xl font-black text-amber-600 mt-2">{totalRemaining}</p>
          </div>
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
            <p className="text-blue-500 text-xs font-bold uppercase tracking-wider">Avg Completion Time</p>
            <p className="text-3xl font-black text-blue-600 mt-2">{formatTime(averageCompletionTime)}</p>
          </div>
        </div>

        {!dataLoading && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-8">
            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-sm font-bold text-gray-900 mb-4">Your Task Distribution</h2>
              <div className="h-64 w-full">
                {totalAssigned > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie 
                        data={[
                          { name: 'Completed', value: totalCompleted, color: '#10B981' },
                          { name: 'Remaining', value: totalRemaining, color: '#F59E0B' }
                        ]} 
                        dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} stroke="none"
                      >
                        {[
                          { name: 'Completed', value: totalCompleted, color: '#10B981' },
                          { name: 'Remaining', value: totalRemaining, color: '#F59E0B' }
                        ].map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 text-sm">No tasks assigned to you yet</div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-sm font-bold text-gray-900 mb-4">Top 5 Performers</h2>
              <div className="h-64 w-full">
                {leaderboard.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={leaderboard.slice(0, 5).map(r => ({ name: r.name.split(' ')[0], hours: r.total_logged_hours }))} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#6B7280' }} />
                      <RechartsTooltip cursor={{ fill: '#F3F4F6' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px' }} />
                      <Bar dataKey="hours" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={40} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-gray-400 text-sm">No data available</div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
          <div className="flex items-center gap-2 mb-6">
            <TrendingUp className="text-blue-600" size={24} />
            <h2 className="text-xl font-bold text-gray-900">Team Leaderboard</h2>
          </div>

          {dataLoading ? (
            <div className="text-center py-12 flex flex-col items-center justify-center gap-2">
              <Loader2 className="animate-spin text-blue-500" size={28} />
              <p className="text-gray-500 text-sm">Loading leaderboard data...</p>
            </div>
          ) : (
            <LeaderboardTable rows={leaderboard} onRowClick={handleRowClick} />
          )}
        </div>
          </>
        ) : (
          /* Seva Reports Tab */
          <div className="bg-[#f0f2f5] rounded-2xl shadow-inner border border-gray-200 overflow-hidden flex flex-col h-[800px]">
            <div className="bg-white p-4 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2">
                <Clock className="text-indigo-600" size={24} />
                <h2 className="text-xl font-bold text-gray-900">Team Seva Log</h2>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex bg-gray-100 p-1 rounded-xl">
                  {['week', 'month', 'last_month', 'all'].map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setTimeFilter(filter as any)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${timeFilter === filter ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                    >
                      {filter.replace('_', ' ')}
                    </button>
                  ))}
                </div>
                <div className="bg-red-50 border border-red-100 px-3 py-1.5 rounded-xl flex items-center gap-2 shadow-sm">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                  </span>
                  <span className="text-xs font-bold text-red-700">Ends In: {timeLeft}</span>
                </div>
              </div>
            </div>

            {/* Chat Area */}
            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
              {loadingLogs ? (
                <div className="h-full flex flex-col items-center justify-center gap-2">
                  <Loader2 className="animate-spin text-indigo-500" size={28} />
                  <p className="text-gray-500 text-sm">Loading reports...</p>
                </div>
              ) : filteredLogs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center">
                  <p className="text-gray-500 text-sm bg-white px-4 py-2 rounded-full shadow-sm border border-gray-200">No seva reports found for this period.</p>
                </div>
              ) : (
                Object.entries(filteredLogs.reduce((acc, log) => {
                  const dateStr = new Date(log.date).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
                  if (!acc[dateStr]) acc[dateStr] = [];
                  acc[dateStr].push(log);
                  return acc;
                }, {} as Record<string, WorkLog[]>)).map(([dateStr, logs]) => (
                  <div key={dateStr} className="space-y-6">
                    {/* Date Separator */}
                    <div className="flex justify-center my-6">
                      <div className="bg-white/80 backdrop-blur-sm shadow-sm border border-gray-200 text-gray-500 text-xs font-bold px-4 py-1.5 rounded-full flex items-center gap-2">
                        {dateStr}
                        <span className="bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded-md text-[10px]">{logs.reduce((sum, l) => sum + l.hours_worked, 0)} Hrs</span>
                      </div>
                    </div>
                    
                    {/* Chat Messages */}
                    {logs.map(log => {
                      const isMe = log.user_id === user?.id;
                      return (
                        <div key={log.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'} w-full`}>
                          <div className={`flex gap-3 max-w-[85%] md:max-w-[70%] ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                            {/* Avatar */}
                            <div className="shrink-0 mt-auto mb-1">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-xs shadow-sm
                                ${isMe ? 'bg-indigo-600' : 'bg-gradient-to-br from-gray-400 to-gray-500'}`}>
                                {(log.user?.full_name || '?')[0].toUpperCase()}
                              </div>
                            </div>
                            
                            {/* Bubble */}
                            <div className="flex flex-col gap-1">
                              {!isMe && (
                                <span className="text-xs font-bold text-gray-500 ml-1">{log.user?.full_name}</span>
                              )}
                              <div className={`p-3 md:p-4 rounded-2xl shadow-sm border relative
                                ${isMe 
                                  ? 'bg-indigo-600 text-white rounded-br-none border-indigo-700' 
                                  : 'bg-white text-gray-800 rounded-bl-none border-gray-200'}`}>
                                
                                <p className="text-sm whitespace-pre-wrap leading-relaxed">{log.description || <span className="italic opacity-70">No details provided</span>}</p>
                                
                                {/* Metadata Row */}
                                <div className={`flex items-center justify-between gap-4 mt-3 pt-2 border-t ${isMe ? 'border-indigo-500/50 text-indigo-100' : 'border-gray-100 text-gray-400'} text-[10px] font-semibold`}>
                                  <span>{new Date(log.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>
                                  <span className={`px-2 py-0.5 rounded-full ${isMe ? 'bg-indigo-700' : 'bg-gray-100 text-gray-600'}`}>
                                    {log.hours_worked} Hrs
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* Activity Timeline Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-5 border-b border-gray-100 bg-gray-50/50">
              <div>
                <h3 className="font-bold text-xl text-gray-900">{selectedUser.name}'s Activity</h3>
                <p className="text-sm text-gray-500 mt-0.5">Timeline of tasks and logged hours</p>
              </div>
              <button 
                onClick={() => setSelectedUser(null)}
                className="text-gray-400 hover:text-gray-600 transition-colors bg-white rounded-full p-2 border border-gray-200 shadow-sm"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto flex-1">
              {logsLoading ? (
                <div className="flex flex-col items-center justify-center py-12">
                  <Loader2 className="animate-spin text-blue-500 mb-3" size={32} />
                  <p className="text-sm font-medium text-gray-500">Loading activity timeline...</p>
                </div>
              ) : timeline.length === 0 ? (
                <div className="text-center py-12">
                  <Clock className="mx-auto text-gray-300 mb-3" size={48} />
                  <p className="text-gray-500 font-medium text-sm">No activity recorded yet.</p>
                </div>
              ) : (
                <div className="relative border-l-2 border-gray-100 ml-4 pl-6 space-y-6">
                  {timeline.map((event, index) => {
                    const isLog = event.type === 'log';
                    return (
                      <div key={index} className="relative">
                        {/* Timeline node */}
                        <div className={`absolute -left-[35px] top-1 w-6 h-6 rounded-full flex items-center justify-center border-2 border-white shadow-sm
                          ${isLog ? 'bg-blue-500' : 'bg-emerald-500'}`}>
                          {isLog ? <Clock size={12} className="text-white" /> : <CheckCircle2 size={12} className="text-white" />}
                        </div>
                        
                        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
                          {isLog ? (
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-xs font-bold text-blue-500 uppercase tracking-wider">Hours Logged</span>
                                <span className="text-xs text-gray-400 font-medium">
                                  {event.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                                </span>
                              </div>
                              <p className="text-gray-800 text-sm mt-1">Logged <strong className="text-blue-600 font-black">{event.data.hours_worked} hours</strong> for the day.</p>
                            </div>
                          ) : (
                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-xs font-bold text-emerald-500 uppercase tracking-wider">Task Completed</span>
                                <span className="text-xs text-gray-400 font-medium">
                                  {event.date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })},{' '}
                                  {event.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                </span>
                              </div>
                              <p className="text-gray-900 font-bold text-base mt-1">{event.data.title}</p>
                              {event.data.description && <p className="text-gray-500 text-sm mt-1">{event.data.description}</p>}
                              {event.data.time_spent > 0 && (
                                <p className="text-xs text-gray-500 mt-2 bg-gray-50 inline-block px-2 py-1 rounded-md border border-gray-100">
                                  Time spent: {formatTime(event.data.time_spent)}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, setDoc, updateDoc } from 'firebase/firestore';
import { createTeam, loadOwnedTeams, ensureUserProfile } from '@/lib/data';
import { Plus, Users, Clock } from 'lucide-react';
import toast from 'react-hot-toast';

interface TeamData {
  id: string;
  name: string;
  created_at: string;
}

interface User {
  id: string;
  email?: string;
  user_metadata?: {
    full_name?: string;
  };
  full_name?: string;
}

export default function Dashboard({ user }: { user: User }) {
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateTeam, setShowCreateTeam] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [hoursWorked, setHoursWorked] = useState('');
  const [isLoggingHours, setIsLoggingHours] = useState(false);

  useEffect(() => {
    loadTeams();
  }, [user]);

  const loadTeams = async () => {
    try {
      setLoading(true);
      const data = await loadOwnedTeams(user.id);
      setTeams(data || []);
    } catch (error: any) {
      console.error('Error loading teams:', error?.message || error);
      toast.error('Could not load teams. Using MOCK TEAMS for preview.');
      setTeams([
        { id: 't-1', name: 'Sales Growth Team', created_at: new Date().toISOString() },
        { id: 't-2', name: 'Product Marketing', created_at: new Date(Date.now() - 86400000).toISOString() }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) { toast.error('Please enter a team name'); return; }

    try {
      await ensureUserProfile({
        id: user.id,
        email: user.email,
        fullName: user.user_metadata?.full_name || user.full_name
      });

      await createTeam(user.id, teamName.trim());

      toast.success('Team created successfully!');
      setTeamName('');
      setShowCreateTeam(false);
      await loadTeams();
    } catch (error: any) {
      toast.error(error.message || 'Failed to create team');
    }
  };

  const [sevaDescription, setSevaDescription] = useState('');

  const handleLogHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hoursWorked || !sevaDescription.trim()) return;
    const hours = parseFloat(hoursWorked);
    if (isNaN(hours) || hours <= 0 || hours > 24) {
      toast.error('Please enter a valid number of hours (0.1 to 24)');
      return;
    }

    try {
      setIsLoggingHours(true);
      const today = new Date().toISOString().split('T')[0];
      
      const q = query(collection(db, 'work_logs'), where('user_id', '==', user.id), where('date', '==', today));
      const snap = await getDocs(q);
      
      if (snap.empty) {
        await setDoc(doc(collection(db, 'work_logs')), {
          user_id: user.id,
          date: today,
          hours_worked: hours,
          description: sevaDescription.trim(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });
      } else {
        await updateDoc(doc(db, 'work_logs', snap.docs[0].id), {
          hours_worked: hours,
          description: sevaDescription.trim(),
          updated_at: new Date().toISOString()
        });
      }

      toast.success(`Logged ${hours} hours for today!`);
      setHoursWorked('');
      setSevaDescription('');
    } catch (error: any) {
      console.error('Error logging hours:', error);
      toast.error(error.message || 'Failed to log hours.');
    } finally {
      setIsLoggingHours(false);
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 py-8 pb-20 md:pb-8">
      {/* Welcome Section */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">
          Welcome back, {user.user_metadata?.full_name || user.full_name || user.email}!
        </h1>
        <p className="text-gray-600 mt-2">Manage your teams, tasks, and daily seva</p>
      </div>
      
      {/* Daily Seva Report Form */}
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 mb-8">
        <div className="flex items-center gap-3 mb-4 text-blue-600">
          <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
            <Clock size={20} />
          </div>
          <h2 className="text-xl font-bold text-gray-900">Submit Daily Seva Report</h2>
        </div>
        <p className="text-sm text-gray-500 mb-6">Log your hours and describe the service you completed today. Note: You must submit before midnight.</p>
        
        <form onSubmit={handleLogHours} className="space-y-4 max-w-2xl">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Hours Worked Today *</label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="24"
              value={hoursWorked}
              onChange={(e) => setHoursWorked(e.target.value)}
              placeholder="e.g. 8"
              className="w-full sm:w-1/3 px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium bg-gray-50/50"
              disabled={isLoggingHours}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Detailed Description *</label>
            <textarea
              value={sevaDescription}
              onChange={(e) => setSevaDescription(e.target.value)}
              placeholder="Describe exactly what tasks you completed in these hours..."
              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px] resize-y bg-gray-50/50"
              disabled={isLoggingHours}
              required
            />
          </div>
          <button
            type="submit"
            disabled={isLoggingHours || !hoursWorked || !sevaDescription.trim()}
            className="bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white px-6 py-3 rounded-xl font-semibold transition-all shadow-sm hover:shadow-md disabled:opacity-50 flex items-center justify-center gap-2 w-full sm:w-auto"
          >
            {isLoggingHours ? 'Submitting...' : 'Submit Report'}
          </button>
        </form>
      </div>

      {/* Stats Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Active Teams</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">{teams.length}</p>
            </div>
            <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
              <Users className="text-blue-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Total Members</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">0</p>
            </div>
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
              <Users className="text-green-600" size={24} />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm">Pending Tasks</p>
              <p className="text-3xl font-bold text-gray-900 mt-2">0</p>
            </div>
            <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
              <Plus className="text-amber-600" size={24} />
            </div>
          </div>
        </div>
      </div>

      {/* Teams Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-900">Your Teams</h2>
          <button
            onClick={() => setShowCreateTeam(!showCreateTeam)}
            className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg transition-colors"
          >
            <Plus size={20} />
            <span>New Team</span>
          </button>
        </div>

        {/* Create Team Form */}
        {showCreateTeam && (
          <form onSubmit={handleCreateTeam} className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                placeholder="Enter team name (e.g., Marketing, Development)"
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-2 rounded-lg transition-colors font-medium"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => setShowCreateTeam(false)}
                className="bg-gray-300 hover:bg-gray-400 text-gray-800 px-6 py-2 rounded-lg transition-colors font-medium"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {/* Teams List */}
        {loading ? (
          <div className="text-center py-8">
            <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
            <p className="text-gray-600 mt-2">Loading teams...</p>
          </div>
        ) : teams.length === 0 ? (
          <div className="text-center py-12">
            <Users className="mx-auto text-gray-400 mb-4" size={48} />
            <p className="text-gray-600 mb-4">No teams yet. Create one to get started!</p>
            <button
              onClick={() => setShowCreateTeam(true)}
              className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-2 rounded-lg transition-colors font-medium"
            >
              Create Your First Team
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teams.map((team) => (
              <div
                key={team.id}
                className="p-4 border border-gray-200 rounded-lg hover:shadow-md transition-shadow cursor-pointer"
              >
                <h3 className="font-semibold text-gray-900 mb-2">{team.name}</h3>
                <p className="text-gray-600 text-sm mb-3">
                  Created {new Date(team.created_at).toLocaleDateString()}
                </p>
                <button className="w-full bg-blue-50 text-blue-600 hover:bg-blue-100 py-2 rounded-lg transition-colors font-medium text-sm">
                  View Team
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

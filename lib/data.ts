import { db, storage } from '@/lib/firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  addDoc, 
  query, 
  where, 
  orderBy, 
  updateDoc,
  serverTimestamp,
  limit
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type {
  Department,
  LeaderboardRow,
  NotificationItem,
  Task,
  TaskStatus,
  Team,
  TeamMember,
  WorkLog,
} from '@/lib/types';
import { calculateScore } from '@/lib/utils';

const DEFAULT_DEPARTMENTS: Department['name'][] = [
  'Marketing',
  'Orders',
  'Development',
  'Wholesale',
  'SEO',
  'Sales',
];

export async function ensureUserProfile(params: {
  id: string;
  email: string | undefined;
  fullName?: string;
}) {
  const { id, email, fullName } = params;
  if (!email) return;

  const userRef = doc(db, 'users', id);
  const snap = await getDoc(userRef);
  if (!snap.exists()) {
    await setDoc(userRef, {
      email,
      full_name: fullName ?? null,
      created_at: new Date().toISOString()
    });
  } else if (fullName && !snap.data().full_name) {
    await updateDoc(userRef, { full_name: fullName });
  }
}

export async function loadOwnedTeams(ownerId: string): Promise<Team[]> {
  const q = query(
    collection(db, 'teams'),
    where('owner_id', '==', ownerId)
    // Removed orderBy to avoid requiring a composite index right away, or users can create it.
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Team));
}

export async function createTeam(ownerId: string, name: string) {
  const teamRef = await addDoc(collection(db, 'teams'), {
    owner_id: ownerId,
    name,
    created_at: new Date().toISOString()
  });

  await addDoc(collection(db, 'team_members'), {
    team_id: teamRef.id,
    user_id: ownerId,
    role: 'owner',
    join_date: new Date().toISOString()
  });

  const deptPromises = DEFAULT_DEPARTMENTS.map(deptName => 
    addDoc(collection(db, 'departments'), {
      team_id: teamRef.id,
      name: deptName,
      created_at: new Date().toISOString()
    })
  );
  await Promise.all(deptPromises);

  return { id: teamRef.id, owner_id: ownerId, name, created_at: new Date().toISOString() } as Team;
}

export async function loadTeamMembers(teamId: string): Promise<TeamMember[]> {
  const q = query(
    collection(db, 'team_members'),
    where('team_id', '==', teamId)
  );
  const snap = await getDocs(q);
  
  const members = snap.docs.map(d => ({ id: d.id, ...d.data() } as TeamMember));
  
  // Fetch user details manually
  for (let m of members) {
    const uSnap = await getDoc(doc(db, 'users', m.user_id));
    if (uSnap.exists()) {
      const uData = uSnap.data();
      m.user = { id: m.user_id, email: uData.email, full_name: uData.full_name };
    }
  }
  
  return members;
}

export async function inviteTeamMemberByEmail(params: {
  teamId: string;
  email: string;
  role?: TeamMember['role'];
  invitedBy: string;
}) {
  const { teamId, email, role = 'member', invitedBy } = params;

  const q = query(collection(db, 'users'), where('email', '==', email));
  const snap = await getDocs(q);
  
  if (snap.empty) {
    throw new Error('User not found. Please ask user to register first.');
  }
  
  const userRecord = { id: snap.docs[0].id, ...snap.docs[0].data() };

  // Check if already a member
  const memberQ = query(collection(db, 'team_members'), where('team_id', '==', teamId), where('user_id', '==', userRecord.id));
  const memberSnap = await getDocs(memberQ);
  
  if (memberSnap.empty) {
    await addDoc(collection(db, 'team_members'), {
      team_id: teamId,
      user_id: userRecord.id,
      role,
      join_date: new Date().toISOString()
    });
  } else {
    await updateDoc(doc(db, 'team_members', memberSnap.docs[0].id), { role });
  }

  await addDoc(collection(db, 'notifications'), {
    user_id: userRecord.id,
    type: 'task_updated',
    message: `You were added to a team by ${invitedBy}.`,
    is_read: false,
    created_at: new Date().toISOString()
  });
}

export async function loadTeamDepartments(teamId: string): Promise<Department[]> {
  const q = query(
    collection(db, 'departments'),
    where('team_id', '==', teamId)
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() } as Department));
}

export async function createTask(input: {
  title: string;
  description: string;
  departmentId: string;
  assignedTo: string;
  assignedBy: string;
  dueDate?: string;
}) {
  const taskRef = await addDoc(collection(db, 'tasks'), {
    title: input.title,
    description: input.description,
    department_id: input.departmentId,
    assigned_to: input.assignedTo,
    assigned_by: input.assignedBy,
    status: 'pending',
    progress_percentage: 0,
    time_spent: 0,
    due_date: input.dueDate ?? null,
    created_at: new Date().toISOString()
  });

  // Create assignee record
  await addDoc(collection(db, 'task_assignees'), {
    task_id: taskRef.id,
    user_id: input.assignedTo,
    assigned_at: new Date().toISOString()
  });

  await addDoc(collection(db, 'notifications'), {
    user_id: input.assignedTo,
    task_id: taskRef.id,
    type: 'task_assigned',
    message: `New task assigned: ${input.title}`,
    is_read: false,
    created_at: new Date().toISOString()
  });

  const snap = await getDoc(taskRef);
  return { id: snap.id, ...snap.data() } as Task;
}

export async function loadTasksForUser(userId: string): Promise<Task[]> {
  // Firestore limitation: cannot use OR easily without composite queries in some SDK versions, 
  // so we'll fetch assignedTo and assignedBy separately and merge.
  
  const assignedToQ = query(collection(db, 'tasks'), where('assigned_to', '==', userId));
  const assignedByQ = query(collection(db, 'tasks'), where('assigned_by', '==', userId));
  
  const [snapTo, snapBy] = await Promise.all([getDocs(assignedToQ), getDocs(assignedByQ)]);
  
  const taskMap = new Map<string, any>();
  snapTo.docs.forEach(d => taskMap.set(d.id, { id: d.id, ...d.data() }));
  snapBy.docs.forEach(d => taskMap.set(d.id, { id: d.id, ...d.data() }));
  
  const tasks = Array.from(taskMap.values()) as Task[];
  
  // Fetch department names
  for (let t of tasks) {
    if (t.department_id) {
      const deptSnap = await getDoc(doc(db, 'departments', t.department_id));
      if (deptSnap.exists()) {
        t.department = { id: deptSnap.id, ...deptSnap.data() } as Department;
      }
    }
  }
  
  return tasks.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export async function startTask(taskId: string) {
  await updateDoc(doc(db, 'tasks', taskId), {
    status: 'in_progress',
    started_at: new Date().toISOString()
  });
}

export async function updateTaskProgress(input: {
  taskId: string;
  progress: number;
  timeSpent: number;
  status?: TaskStatus;
  comment?: string;
  userId: string;
}) {
  const payload: any = {
    progress_percentage: input.progress,
    time_spent: input.timeSpent,
  };

  if (input.status) payload.status = input.status;
  if (input.progress >= 100) {
    payload.status = 'completed';
    payload.completed_at = new Date().toISOString();
  }

  await updateDoc(doc(db, 'tasks', input.taskId), payload);

  if (input.comment && input.comment.trim()) {
    await addDoc(collection(db, 'task_comments'), {
      task_id: input.taskId,
      user_id: input.userId,
      comment: input.comment.trim(),
      created_at: new Date().toISOString()
    });
  }

  await addDoc(collection(db, 'notifications'), {
    user_id: input.userId,
    task_id: input.taskId,
    type: input.progress >= 100 ? 'task_completed' : 'task_updated',
    message: input.progress >= 100 ? 'A task has been marked completed.' : `Task progress updated to ${input.progress}%.`,
    is_read: false,
    created_at: new Date().toISOString()
  });
}

export async function uploadTaskAudio(input: {
  taskId: string;
  file: Blob;
  userId: string;
}) {
  const fileName = `${input.userId}/${input.taskId}-${Date.now()}.webm`;
  const storageRef = ref(storage, `task-audio/${fileName}`);
  
  await uploadBytes(storageRef, input.file, { contentType: 'audio/webm' });
  const downloadUrl = await getDownloadURL(storageRef);

  await addDoc(collection(db, 'task_attachments'), {
    task_id: input.taskId,
    file_type: 'audio',
    file_url: downloadUrl,
    file_name: fileName,
    file_size: input.file.size,
    created_at: new Date().toISOString()
  });

  return downloadUrl;
}

export async function uploadTaskImage(input: {
  taskId: string;
  file: File | Blob;
  userId: string;
}) {
  const fileName = `${input.userId}/${input.taskId}-${Date.now()}-${input.file instanceof File ? input.file.name : 'image.jpg'}`;
  const storageRef = ref(storage, `task-images/${fileName}`);
  
  await uploadBytes(storageRef, input.file, { contentType: input.file.type || 'image/jpeg' });
  const downloadUrl = await getDownloadURL(storageRef);

  await addDoc(collection(db, 'task_attachments'), {
    task_id: input.taskId,
    file_type: 'image',
    file_url: downloadUrl,
    file_name: fileName,
    file_size: input.file.size,
    created_at: new Date().toISOString()
  });

  return downloadUrl;
}

export async function loadNotifications(userId: string): Promise<NotificationItem[]> {
  const q = query(
    collection(db, 'notifications'),
    where('user_id', '==', userId)
    // orderBy('created_at', 'desc') // Will require index
  );
  const snap = await getDocs(q);
  const notifs = snap.docs.map(d => ({ id: d.id, ...d.data() } as NotificationItem));
  return notifs.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 30);
}

export async function markNotificationRead(notificationId: string) {
  await updateDoc(doc(db, 'notifications', notificationId), {
    is_read: true
  });
}

export async function loadLeaderboard(teamId?: string): Promise<LeaderboardRow[]> {
  const usersSnap = await getDocs(collection(db, 'users'));
  const assigneesSnap = await getDocs(collection(db, 'task_assignees'));
  const workLogsSnap = await getDocs(collection(db, 'work_logs'));

  const userMap = new Map<string, {
    tasks_completed: number;
    tasks_assigned: number;
    tasks_remaining: number;
    total_time_spent: number;
    total_logged_hours: number;
  }>();

  usersSnap.docs.forEach((u) => {
    userMap.set(u.id, {
      tasks_completed: 0,
      tasks_assigned: 0,
      tasks_remaining: 0,
      total_time_spent: 0,
      total_logged_hours: 0,
    });
  });

  // Pre-fetch all tasks to join
  const tasksSnap = await getDocs(collection(db, 'tasks'));
  const tasksMap = new Map();
  tasksSnap.docs.forEach(t => tasksMap.set(t.id, t.data()));

  assigneesSnap.docs.forEach((rowSnap) => {
    const row = rowSnap.data();
    const task = tasksMap.get(row.task_id);
    if (!task) return;

    let current = userMap.get(row.user_id);
    if (!current) {
      current = {
        tasks_completed: 0,
        tasks_assigned: 0,
        tasks_remaining: 0,
        total_time_spent: 0,
        total_logged_hours: 0,
      };
      userMap.set(row.user_id, current);
    }

    current.tasks_assigned += 1;
    if (task.status === 'completed') {
      current.tasks_completed += 1;
      current.total_time_spent += Number(task.time_spent || 0);
    } else {
      current.tasks_remaining += 1;
    }
  });

  workLogsSnap.docs.forEach((logSnap) => {
    const log = logSnap.data();
    const current = userMap.get(log.user_id);
    if (current) {
      current.total_logged_hours += Number(log.hours_worked || 0);
    }
  });

  const rows: LeaderboardRow[] = usersSnap.docs.map((uSnap) => {
    const u = uSnap.data();
    const stats = userMap.get(uSnap.id)!;
    const avg = stats.tasks_completed > 0 ? Math.floor(stats.total_time_spent / stats.tasks_completed) : 0;

    return {
      user_id: uSnap.id,
      name: u.full_name || u.email || 'Unknown',
      tasks_completed: stats.tasks_completed,
      tasks_assigned: stats.tasks_assigned,
      tasks_remaining: stats.tasks_remaining,
      avg_completion_time: avg,
      total_time_spent: stats.total_time_spent,
      total_logged_hours: stats.total_logged_hours,
      score: calculateScore(stats.tasks_completed, avg, stats.total_time_spent),
    };
  });

  return rows.sort((a, b) => b.total_logged_hours - a.total_logged_hours);
}

export async function loadUserWorkLogs(userId: string): Promise<WorkLog[]> {
  const q = query(
    collection(db, 'work_logs'),
    where('user_id', '==', userId)
  );
  const snap = await getDocs(q);
  const logs = snap.docs.map(d => ({ id: d.id, ...d.data() } as WorkLog));
  return logs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export async function loadUserCompletedTasks(userId: string): Promise<Task[]> {
  const assigneesQ = query(collection(db, 'task_assignees'), where('user_id', '==', userId));
  const assigneesSnap = await getDocs(assigneesQ);
  
  if (assigneesSnap.empty) return [];
  
  const taskIds = assigneesSnap.docs.map(d => d.data().task_id);
  const tasks: Task[] = [];
  
  // Note: For large arrays, you'd batch this, but for MVP fetching individually or in small batches works.
  // Or fetch all tasks and filter client side. We'll fetch all completed tasks and filter by taskIds.
  const allTasksSnap = await getDocs(query(collection(db, 'tasks'), where('status', '==', 'completed')));
  allTasksSnap.docs.forEach(doc => {
    if (taskIds.includes(doc.id)) {
      tasks.push({ id: doc.id, ...doc.data() } as Task);
    }
  });

  return tasks.sort((a, b) => {
    const timeA = a.completed_at ? new Date(a.completed_at).getTime() : new Date(a.created_at).getTime();
    const timeB = b.completed_at ? new Date(b.completed_at).getTime() : new Date(b.created_at).getTime();
    return timeB - timeA;
  });
}

export async function loadAllWorkLogs(limitDays: number = 180): Promise<WorkLog[]> {
  const q = query(collection(db, 'work_logs'));
  const snap = await getDocs(q);
  
  if (snap.empty) return [];

  const usersSnap = await getDocs(collection(db, 'users'));
  const userMap = new Map();
  usersSnap.docs.forEach(d => {
    userMap.set(d.id, { id: d.id, ...d.data() });
  });

  const now = new Date();
  
  const logs: WorkLog[] = snap.docs.map(d => {
    const data = d.data();
    const u = userMap.get(data.user_id);
    return {
      id: d.id,
      ...data,
      user: u ? { id: u.id, full_name: u.full_name || u.email, email: u.email, department: u.department } : undefined
    } as WorkLog;
  }).filter(log => {
    const logDate = new Date(log.date);
    const diffTime = Math.abs(now.getTime() - logDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    return diffDays <= limitDays;
  });

  return logs.sort((a, b) => {
    const timeA = new Date(a.created_at).getTime();
    const timeB = new Date(b.created_at).getTime();
    return timeB - timeA;
  });
}

import { NextResponse } from 'next/server';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, setDoc, doc } from 'firebase/firestore';

export async function POST(request: Request) {
  try {
    const { fullName, phone, department } = await request.json();

    if (!fullName || !phone || !department) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Check if phone already registered
    const q = query(collection(db, 'users'), where('phone', '==', phone));
    const snap = await getDocs(q);

    if (!snap.empty) {
      return NextResponse.json({ error: 'Phone number already registered' }, { status: 400 });
    }

    const fakeEmail = `${phone}@shopwave.app`;
    const newUserId = crypto.randomUUID();

    const userProfile = {
      full_name: fullName,
      phone: phone,
      department: department,
      email: fakeEmail,
      created_at: new Date().toISOString()
    };

    await setDoc(doc(db, 'users', newUserId), userProfile);

    return NextResponse.json({ success: true, user: { id: newUserId, ...userProfile } });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Internal server error' }, { status: 500 });
  }
}

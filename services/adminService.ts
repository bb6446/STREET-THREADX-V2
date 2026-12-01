import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  query 
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { AdminUser } from '../types';

export const adminService = {
  subscribeToAdmins: (callback: (admins: AdminUser[]) => void, isAdmin: boolean = false) => {
    if (!isAdmin || !auth.currentUser) {
      callback([]);
      return () => {};
    }
    const q = query(collection(db, 'admins'));
    return onSnapshot(q, (snapshot) => {
      const admins = snapshot.docs.map(doc => ({
        ...doc.data()
      })) as AdminUser[];
      callback(admins);
    }, (error) => {
      if (error?.code === 'permission-denied') {
        callback([]);
        return;
      }
      console.error("Admins Subscription Error:", error);
    });
  },

  saveAdmin: async (admin: AdminUser) => {
    await setDoc(doc(db, 'admins', admin.id), admin);
  },

  deleteAdmin: async (adminId: string) => {
    await deleteDoc(doc(db, 'admins', adminId));
  }
};

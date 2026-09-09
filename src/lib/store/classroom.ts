'use client';

import { create } from 'zustand';
import type { ClassroomPayload } from '@/lib/types';

interface ClassroomStore {
  classroom: ClassroomPayload | null;
  setClassroom: (classroom: ClassroomPayload | null) => void;
}

export const useClassroomStore = create<ClassroomStore>((set) => ({
  classroom: null,
  setClassroom: (classroom) => set({ classroom }),
}));

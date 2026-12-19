import { AttendanceRecord, Assignment, StudentProfile, AppConfig, Exam } from '../types';
import { getInitialConfig, getInitialStudents, getInitialAttendance, getInitialAssignments, getInitialExams } from '../data/initialData';

export interface FullAppState {
  config: AppConfig;
  students: StudentProfile[];
  attendance: AttendanceRecord[];
  assignments: Assignment[];
  exams: Exam[];
}

const STORAGE_KEY = 'smart_school_manager_x1';

export const LEGACY_SAMPLE_ASSIGNMENT_IDS = new Set(['ass-1', 'ass-2']);
export const LEGACY_SAMPLE_EXAM_IDS = new Set(['exam-1', 'exam-2']);

const LEGACY_SAMPLE_TEACHER_IDS = new Set(['tch-2', 'tch-3', 'tch-4', 'tch-5']);
const LEGACY_SAMPLE_TEACHER_USERNAMES = new Set(['ahmadi', 'hoseini', 'rezaei', 'karimi']);

export function applyConfigDefaults(rawConfig?: Partial<AppConfig>): AppConfig {
  const initialCfg = getInitialConfig();
  const loadedConfig: AppConfig = { ...initialCfg, ...(rawConfig || {}) };

  if (!loadedConfig.managerPin || loadedConfig.managerPin === '9876') {
    loadedConfig.managerPin = initialCfg.managerPin;
  }
  if (!loadedConfig.adminPin || loadedConfig.adminPin === '1234') {
    loadedConfig.adminPin = initialCfg.adminPin;
  }
  if (loadedConfig.teacherName === 'محمدرضا داودی') {
    loadedConfig.teacherName = initialCfg.teacherName;
  }

  const existingClasses = Array.isArray(loadedConfig.classes) ? loadedConfig.classes : [];
  const mergedClasses = [...existingClasses];
  if (!mergedClasses.includes('هفتم ج')) {
    const idx = mergedClasses.indexOf('هفتم ب');
    if (idx !== -1) mergedClasses.splice(idx + 1, 0, 'هفتم ج');
    else mergedClasses.push('هفتم ج');
  }
  loadedConfig.classes = mergedClasses.length > 0 ? mergedClasses : [...initialCfg.classes];

  loadedConfig.classEitaaLinks = { ...initialCfg.classEitaaLinks, ...(loadedConfig.classEitaaLinks || {}) };
  loadedConfig.classSubjectEitaaLinks = { ...initialCfg.classSubjectEitaaLinks, ...(loadedConfig.classSubjectEitaaLinks || {}) };
  if (!('هفتم ج' in loadedConfig.classEitaaLinks)) {
    loadedConfig.classEitaaLinks['هفتم ج'] = '';
  }
  if (!('هفتم ج' in loadedConfig.classSubjectEitaaLinks)) {
    loadedConfig.classSubjectEitaaLinks['هفتم ج'] = {};
  }

  loadedConfig.academicYear = '۱۴۰۵ - ۱۴۰۶';
  if (loadedConfig.schoolName === 'دبیرستان دوره اول نمونه دولتی شهید چمران') {
    loadedConfig.schoolName = 'دبیرستان امام خمینی سمیرم';
  }

  const defaultTeacher = initialCfg.teachers[0];
  const cloneDefaultTeacher = () => ({
    ...defaultTeacher,
    subjects: [...(defaultTeacher.subjects || [])],
    allowedClasses: [...(defaultTeacher.allowedClasses || [])],
    subjectClasses: Object.fromEntries(
      Object.entries(defaultTeacher.subjectClasses || {}).map(([k, v]) => [k, [...v]])
    ),
  });

  const rawTeachers = Array.isArray(loadedConfig.teachers) ? loadedConfig.teachers : [];
  const filteredTeachers = rawTeachers.filter(
    (t) =>
      !LEGACY_SAMPLE_TEACHER_IDS.has(t.id) &&
      !LEGACY_SAMPLE_TEACHER_USERNAMES.has((t.username || '').toLowerCase())
  );
  const hadLegacySampleTeachers = filteredTeachers.length !== rawTeachers.length;

  if (filteredTeachers.length === 0) {
    loadedConfig.teachers = [cloneDefaultTeacher()];
  } else {
    const isLegacyDawoodi =
      filteredTeachers.length === 1 &&
      (filteredTeachers[0].id === 'tch-1' || filteredTeachers[0].username === 'dawoodi') &&
      (filteredTeachers[0].pin === '1234' ||
        hadLegacySampleTeachers ||
        Boolean(filteredTeachers[0].subjectClasses && 'علوم تجربی' in filteredTeachers[0].subjectClasses));

    loadedConfig.teachers = isLegacyDawoodi ? [cloneDefaultTeacher()] : filteredTeachers;
  }

  // Sanitize teacher subjectClasses mapping strictly without fallback to all classes
  if (loadedConfig.teachers && loadedConfig.classes) {
    const classSet = new Set(loadedConfig.classes);
    loadedConfig.teachers = loadedConfig.teachers.map((t) => {
      const subMap: Record<string, string[]> = {};
      if (t.subjectClasses && typeof t.subjectClasses === 'object') {
        Object.entries(t.subjectClasses).forEach(([sub, clsList]) => {
          if (Array.isArray(clsList)) {
            subMap[sub] = clsList.filter((c) => classSet.has(c));
          }
        });
      }

      const allowed = Array.from(new Set(Object.values(subMap).flat()));

      return {
        ...t,
        allowedClasses: allowed,
        subjectClasses: subMap,
      };
    });
  }

  return loadedConfig;
}

export function loadLocalState(): FullAppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const initialStudents = getInitialStudents();
    if (!raw) {
      return {
        config: getInitialConfig(),
        students: initialStudents,
        attendance: getInitialAttendance(),
        assignments: getInitialAssignments(),
        exams: getInitialExams(),
      };
    }
    const parsed = JSON.parse(raw);
    const loadedConfig = applyConfigDefaults(parsed.config);

    // Filter out dummy sample students, keep user created or 8-B students
    const dummyNames = new Set([
      'علی رضایی', 'محمد حسینی', 'سارا احمدی', 'امیرمهدی کریمی',
      'فاطمه موسوی', 'پارسا صادقی', 'نیلوفر مرادی', 'حسین کاظمی'
    ]);

    const rawStudents: StudentProfile[] = Array.isArray(parsed.students) && parsed.students.length > 0 
      ? parsed.students.filter((s: StudentProfile) => !dummyNames.has(s.name.trim()))
      : [];

    const existingCodes = new Set(rawStudents.map(s => s.code).filter(Boolean));
    const existingNames = new Set(rawStudents.map(s => s.name.trim()));

    const mergedStudents = [...rawStudents];
    initialStudents.forEach(st => {
      if ((st.code && existingCodes.has(st.code)) || existingNames.has(st.name.trim())) {
        const idx = mergedStudents.findIndex(s => (st.code && s.code === st.code) || s.name.trim() === st.name.trim());
        if (idx !== -1) {
          mergedStudents[idx] = {
            ...mergedStudents[idx],
            fatherName: mergedStudents[idx].fatherName || st.fatherName,
            code: mergedStudents[idx].code || st.code,
            className: 'هشتم ب'
          };
        }
      } else {
        mergedStudents.push(st);
      }
    });

    // Remove dummy records from attendance
    const attendance = (parsed.attendance || []).filter((a: AttendanceRecord) => !dummyNames.has(a.studentName.trim()));

    const assignments = Array.isArray(parsed.assignments)
      ? parsed.assignments.filter((a: Assignment) => !LEGACY_SAMPLE_ASSIGNMENT_IDS.has(a.id))
      : [];
    const exams = Array.isArray(parsed.exams)
      ? parsed.exams.filter((e: Exam) => !LEGACY_SAMPLE_EXAM_IDS.has(e.id))
      : [];

    return {
      config: loadedConfig,
      students: mergedStudents.length > 0 ? mergedStudents : initialStudents,
      attendance: attendance,
      assignments,
      exams,
    };
  } catch (err) {
    console.error('Error loading state from localStorage:', err);
    return {
      config: getInitialConfig(),
      students: getInitialStudents(),
      attendance: getInitialAttendance(),
      assignments: getInitialAssignments(),
      exams: getInitialExams(),
    };
  }
}

export function saveLocalState(state: FullAppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Error saving state to localStorage:', err);
  }
}

/**
 * خروجی کل اطلاعات سیستم به فرمت JSON جهت پشتیبان‌گیری مطمئن
 */
export function exportBackupJSON(state: FullAppState): void {
  const jsonStr = JSON.stringify(state, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const date = new Date().toISOString().split('T')[0];
  a.download = `School_Backup_${date}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * خروجی اکسل سوابق حضور و غیاب با انکودینگ UTF-8 و کاراکتر BOM برای باز شدن صحیح در اکسل فارسی
 */
export function exportAttendanceToCSV(records: AttendanceRecord[]): void {
  if (records.length === 0) {
    alert('رکوردی برای صدور فایل اکسل موجود نیست.');
    return;
  }

  const headers = ['ردیف', 'نام دانش‌آموز', 'کلاس', 'درس', 'تاریخ شمسی', 'ساعت ثبت', 'یادداشت دبیر'];
  const rows: string[][] = [headers];

  records.forEach((r, idx) => {
    rows.push([
      (idx + 1).toString(),
      r.studentName,
      r.className,
      r.subject,
      r.shamsiDate,
      r.timeString,
      r.notes || '-',
    ]);
  });

  const csvContent =
    '\uFEFF' +
    rows.map((r) => r.map((cell) => `"${(cell || '').replace(/"/g, '""')}"`).join(',')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const date = new Date().toISOString().split('T')[0];
  a.download = `حضور_و_غیاب_${date}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * خروجی اکسل نمرات و تکالیف
 */
export function exportGradesToCSV(assignment: Assignment, students: StudentProfile[]): void {
  const headers = ['ردیف', 'نام دانش‌آموز', 'کلاس', 'عنوان تکلیف', 'نمره', 'نشان', 'نظر دبیر'];
  const rows: string[][] = [headers];

  const targetStudents = students.filter(
    (s) => assignment.className === 'همه کلاس‌ها' || s.className === assignment.className
  );

  targetStudents.forEach((st, idx) => {
    const g = (st.id && assignment.grades[st.id]) || assignment.grades[st.name] || Object.values(assignment.grades || {}).find(item => (st.id && item.studentId === st.id) || item.studentName === st.name);
    rows.push([
      (idx + 1).toString(),
      st.name,
      st.className,
      assignment.title,
      g?.score || 'ثبت نشده',
      g?.badge ? (g.badge === 'positive' ? '+ مثبت' : g.badge === 'star' ? 'ستاره' : '- منفی') : '-',
      g?.note || '-',
    ]);
  });

  const csvContent =
    '\uFEFF' +
    rows.map((r) => r.map((cell) => `"${(cell || '').replace(/"/g, '""')}"`).join(',')).join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `نمرات_${assignment.title.replace(/\s+/g, '_')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Shield, AlertCircle, CheckCircle2, Lock, Save, RefreshCw } from 'lucide-react';
import {
  ALL_MODULES, ALL_ACTIONS, ALL_ROLES, getMatrix, setPermissions,
  type AppRole, type ModuleKey, type Action,
} from '@/lib/permissions';

const ACTION_LABELS: Record<Action, string> = {
  view: 'مشاهده', create: 'ایجاد', edit: 'ویرایش', delete: 'حذف', approve: 'تأیید',
};

// Colors associated with each action to provide intuitive visual hierarchy
const ACTION_COLORS: Record<Action, { bg: string; text: string; border: string; checkedBg: string }> = {
  view: {
    bg: 'bg-emerald-50/50 dark:bg-emerald-950/10',
    text: 'text-emerald-700 dark:text-emerald-400',
    border: 'border-emerald-100 dark:border-emerald-900/30',
    checkedBg: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400',
  },
  create: {
    bg: 'bg-blue-50/50 dark:bg-blue-950/10',
    text: 'text-blue-700 dark:text-blue-400',
    border: 'border-blue-100 dark:border-blue-900/30',
    checkedBg: 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-400',
  },
  edit: {
    bg: 'bg-amber-50/50 dark:bg-amber-950/10',
    text: 'text-amber-700 dark:text-amber-400',
    border: 'border-amber-100 dark:border-amber-900/30',
    checkedBg: 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400',
  },
  delete: {
    bg: 'bg-rose-50/50 dark:bg-rose-950/10',
    text: 'text-rose-700 dark:text-rose-400',
    border: 'border-rose-100 dark:border-rose-900/30',
    checkedBg: 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-400',
  },
  approve: {
    bg: 'bg-violet-50/50 dark:bg-violet-950/10',
    text: 'text-violet-700 dark:text-violet-400',
    border: 'border-violet-100 dark:border-violet-900/30',
    checkedBg: 'bg-violet-500/10 border-violet-500/30 text-violet-700 dark:text-violet-400',
  },
};

const ROLE_LABELS: Record<AppRole, string> = {
  developer: 'توسعه‌دهنده',
  admin: 'مدیر سیستم',
  senior_manager: 'مدیر ارشد',
  supervisor: 'سرپرست',
  safety_officer: 'مسئول ایمنی',
  medical_officer: 'مسئول پزشکی',
  viewer: 'بازدیدکننده',
};

const ROLE_COLORS: Record<AppRole, string> = {
  developer: 'bg-zinc-100 text-zinc-800 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:border-zinc-700',
  admin: 'bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-900/30',
  senior_manager: 'bg-violet-50 text-violet-700 border-violet-100 dark:bg-violet-950/30 dark:text-violet-400 dark:border-violet-900/30',
  supervisor: 'bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-900/30',
  safety_officer: 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/30',
  medical_officer: 'bg-teal-50 text-teal-700 border-teal-100 dark:bg-teal-950/30 dark:text-teal-400 dark:border-teal-900/30',
  viewer: 'bg-slate-50 text-slate-600 border-slate-100 dark:bg-slate-800/50 dark:text-slate-400 dark:border-slate-700/50',
};

interface Props {
  /** Effective current role — must be `developer` for edit; otherwise the matrix is read-only. */
  currentRole: AppRole | string | null | undefined;
}

const PermissionsMatrix: React.FC<Props> = ({ currentRole }) => {
  const [matrix, setMatrix] = useState<Record<AppRole, Record<ModuleKey, Action[]>> | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const editable = currentRole === 'developer';

  const loadPermissions = () => {
    getMatrix().then(setMatrix);
  };

  useEffect(() => { 
    loadPermissions(); 
  }, []);

  const toggle = (role: AppRole, mod: ModuleKey, action: Action) => {
    if (!editable || !matrix) return;
    const current = matrix[role][mod];
    const next = current.includes(action) ? current.filter((a) => a !== action) : [...current, action];
    setMatrix({ ...matrix, [role]: { ...matrix[role], [mod]: next } });
    setDirty(true);
  };

  const save = async () => {
    if (!matrix) return;
    setSaving(true);
    try {
      for (const role of ALL_ROLES) {
        for (const { key } of ALL_MODULES) {
          await setPermissions(role, key, matrix[role][key]);
        }
      }
      toast({ 
        title: 'تنظیمات با موفقیت ذخیره شد', 
        description: 'ماتریس دسترسی نقش‌ها به‌روز شد. دسترسی‌های کاربران بلافاصله همگام‌سازی می‌شود.' 
      });
      setDirty(false);
    } catch (e: any) {
      toast({ title: 'خطا در ذخیره‌سازی', description: e.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  if (!matrix) {
    return (
      <div className="flex flex-col items-center justify-center p-12 bg-card rounded-xl border border-border/50">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-3" />
        <p className="text-sm text-muted-foreground">در حال بارگذاری ماتریس دسترسی...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="border border-border/50 shadow-sm overflow-hidden bg-card">
        <CardHeader className="bg-muted/15 border-b border-border/30 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="space-y-1">
              <CardTitle className="text-xl font-bold flex items-center gap-2">
                <Shield className="w-5 h-5 text-primary" /> 
                مدیریت سطوح و ماتریس دسترسی نقش‌ها
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm mt-1">
                {editable
                  ? 'به عنوان توسعه‌دهنده سیستم، مجاز به ویرایش و پیکربندی دسترسی تک‌تک نقش‌ها به ماژول‌های برنامه هستید.'
                  : 'در حال حاضر در وضعیت نمایشی قرار دارید. تنها نقش‌های «توسعه‌دهنده» قادر به تغییر سطوح دسترسی هستند.'}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={loadPermissions} className="h-9">
                <RefreshCw className="w-4 h-4 ml-1.5" />
                بارگذاری مجدد
              </Button>
              {editable && (
                <Button 
                  onClick={save} 
                  disabled={!dirty || saving} 
                  size="sm"
                  className="bg-primary text-primary-foreground h-9 hover:scale-[1.01] transition-transform"
                >
                  {saving ? <Loader2 className="w-4 h-4 ml-1.5 animate-spin" /> : <Save className="w-4 h-4 ml-1.5" />}
                  ذخیره تغییرات
                </Button>
              )}
            </div>
          </div>
          
          {/* Status banner */}
          <div className={`mt-4 p-3 rounded-lg border flex items-start gap-2 text-xs ${
            editable 
              ? 'bg-emerald-50/50 dark:bg-emerald-950/10 text-emerald-800 dark:text-emerald-300 border-emerald-200/50' 
              : 'bg-amber-50/50 dark:bg-amber-950/10 text-amber-800 dark:text-amber-300 border-amber-200/50'
          }`}>
            {editable ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-semibold">تغییرات زنده: </span>
                  با تغییر خانه‌های جدول زیر و کلیک روی دکمه ذخیره، تغییرات بلافاصله روی کاربران اعمال می‌شود.
                </div>
              </>
            ) : (
              <>
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                <div>
                  <span className="font-semibold">وضعیت فقط خواندنی (Read-Only): </span>
                  دسترسی‌های فعال با پس‌زمینه رنگی مشخص شده‌اند. برای ویرایش باید با نقش <span className="font-semibold">developer</span> وارد سیستم شوید.
                </div>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-muted/40 border-b border-border/50">
                  <th className="p-4 text-right sticky right-0 bg-card z-10 border-b border-border/50 min-w-[130px] font-semibold text-sm">
                    ماژول / بخش کاری
                  </th>
                  {ALL_ROLES.map((r) => (
                    <th key={r} className="p-3 text-center border-r border-border/40 min-w-[125px] font-semibold text-xs bg-muted/20">
                      <div className="flex flex-col items-center gap-1.5">
                        <span>{ROLE_LABELS[r]}</span>
                        <Badge variant="outline" className={`${ROLE_COLORS[r]} text-[10px] py-0 px-1.5 font-normal rounded-md border shadow-2xs`}>
                          {r}
                        </Badge>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {ALL_MODULES.map(({ key, label }) => (
                  <tr key={key} className="hover:bg-muted/10 transition-colors">
                    <td className="p-4 font-semibold text-sm sticky right-0 bg-card z-10 shadow-[2px_0_5px_rgba(0,0,0,0.02)] border-l border-border/30">
                      <div className="flex items-center gap-2">
                        <div className="w-1.5 h-6 bg-primary rounded-full" />
                        <span>{label}</span>
                      </div>
                    </td>
                    {ALL_ROLES.map((r) => (
                      <td key={r} className="p-2 border-r border-border/30">
                        <div className="flex flex-col gap-1.5 items-center">
                          {ALL_ACTIONS.map((a) => {
                            const checked = matrix[r][key].includes(a);
                            const style = ACTION_COLORS[a];
                            return (
                              <label 
                                key={a} 
                                className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md border text-[10px] transition-all select-none ${
                                  checked 
                                    ? style.checkedBg 
                                    : 'bg-background border-slate-100 dark:border-zinc-800 text-muted-foreground opacity-60 hover:opacity-100'
                                } ${editable ? 'cursor-pointer hover:border-slate-300 dark:hover:border-zinc-700' : 'cursor-default'}`}
                              >
                                <span className="font-medium">{ACTION_LABELS[a]}</span>
                                <Checkbox
                                  checked={checked}
                                  disabled={!editable}
                                  onCheckedChange={() => toggle(r, key, a)}
                                  className={`h-3.5 w-3.5 border-muted-foreground/30 rounded ${
                                    checked ? 'bg-primary border-primary text-white' : ''
                                  }`}
                                />
                              </label>
                            );
                          })}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PermissionsMatrix;

import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { 
  Loader2, 
  UserPlus, 
  Trash2, 
  Edit, 
  Copy, 
  Check, 
  Shield, 
  User, 
  Mail, 
  Key, 
  Phone, 
  Building,
  CheckCircle2,
  Lock,
  AlertCircle
} from 'lucide-react';
import type { Database } from '@/integrations/supabase/types';
import { z } from 'zod';

type AppRole = Database['public']['Enums']['app_role'];

// Input validation schema for user registration (in Persian)
const userRegisterSchema = z.object({
  email: z.string().trim().email('ایمیل نامعتبر است').max(255, 'ایمیل بیش از حد طولانی است'),
  password: z.string()
    .min(6, 'رمز عبور باید حداقل ۶ کاراکتر باشد')
    .max(100, 'رمز عبور بیش از حد طولانی است'),
  name: z.string().trim().min(2, 'نام باید حداقل ۲ کاراکتر باشد').max(100, 'نام بیش از حد طولانی است'),
  department: z.string().trim().max(100, 'نام بخش بیش از حد طولانی است').optional(),
  phone: z.string().trim().max(20, 'شماره تلفن بیش از حد طولانی است').optional(),
  role: z.enum(['developer', 'admin', 'senior_manager', 'supervisor', 'safety_officer', 'medical_officer', 'viewer'])
});

// Input validation schema for user updates (in Persian)
const userUpdateSchema = z.object({
  name: z.string().trim().min(2, 'نام باید حداقل ۲ کاراکتر باشد').max(100, 'نام بیش از حد طولانی است'),
  department: z.string().trim().max(100, 'نام بخش بیش از حد طولانی است').optional().nullable(),
  role: z.enum(['developer', 'admin', 'senior_manager', 'supervisor', 'safety_officer', 'medical_officer', 'viewer'])
});

interface Organization {
  id: string;
  name: string;
  code: string;
}

interface UserProfile {
  id: string;
  user_id: string;
  name: string;
  email: string | null;
  department: string | null;
  active: boolean | null;
  role?: AppRole;
  organization_id: string | null;
  organization_name?: string;
}

export default function UserManagementContent() {
  const { toast } = useToast();
  const { language } = useLanguage();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  
  // Register form state
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [registerName, setRegisterName] = useState('');
  const [registerDepartment, setRegisterDepartment] = useState('');
  const [registerPhone, setRegisterPhone] = useState('');
  const [registerRole, setRegisterRole] = useState<AppRole>('viewer');
  const [registerOrganization, setRegisterOrganization] = useState('');
  const [registerLoading, setRegisterLoading] = useState(false);

  // New user credentials modal state
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
    recoveryCode: string;
  } | null>(null);
  const [credentialsDialogOpen, setCredentialsDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const roles: { value: AppRole; label: { fa: string; en: string } }[] = [
    { value: 'developer', label: { fa: 'توسعه‌دهنده', en: 'Developer' } },
    { value: 'admin', label: { fa: 'مدیر سیستم', en: 'Admin' } },
    { value: 'senior_manager', label: { fa: 'مدیر ارشد', en: 'Senior Manager' } },
    { value: 'supervisor', label: { fa: 'سرپرست', en: 'Supervisor' } },
    { value: 'safety_officer', label: { fa: 'مسئول ایمنی', en: 'Safety Officer' } },
    { value: 'medical_officer', label: { fa: 'مسئول پزشکی', en: 'Medical Officer' } },
    { value: 'viewer', label: { fa: 'بازدیدکننده', en: 'Viewer' } },
  ];

  const getRoleBadgeStyles = (role: AppRole | undefined) => {
    switch (role) {
      case 'developer':
        return 'bg-zinc-100 text-zinc-800 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:border-zinc-700';
      case 'admin':
        return 'bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-950/30 dark:text-rose-400 dark:border-rose-900/30';
      case 'senior_manager':
        return 'bg-violet-50 text-violet-700 border-violet-100 dark:bg-violet-950/30 dark:text-violet-400 dark:border-violet-900/30';
      case 'supervisor':
        return 'bg-blue-50 text-blue-700 border-blue-100 dark:bg-blue-950/30 dark:text-blue-400 dark:border-blue-900/30';
      case 'safety_officer':
        return 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-900/30';
      case 'medical_officer':
        return 'bg-teal-50 text-teal-700 border-teal-100 dark:bg-teal-950/30 dark:text-teal-400 dark:border-teal-900/30';
      default:
        return 'bg-slate-50 text-slate-600 border-slate-100 dark:bg-slate-800/50 dark:text-slate-400 dark:border-slate-700/50';
    }
  };

  const translations = {
    title: { fa: 'مدیریت کاربران و رده‌های دسترسی', en: 'User & Access Level Management' },
    registerUser: { fa: 'ثبت کاربر جدید', en: 'Register New User' },
    email: { fa: 'ایمیل (نام کاربری)', en: 'Email (Username)' },
    password: { fa: 'رمز عبور', en: 'Password' },
    name: { fa: 'نام و نام خانوادگی', en: 'Full Name' },
    department: { fa: 'بخش', en: 'Department' },
    phone: { fa: 'شماره تلفن', en: 'Phone' },
    role: { fa: 'نقش و رده دسترسی', en: 'Role & Access Level' },
    organization: { fa: 'سازمان', en: 'Organization' },
    actions: { fa: 'عملیات', en: 'Actions' },
    active: { fa: 'فعال', en: 'Active' },
    inactive: { fa: 'غیرفعال', en: 'Inactive' },
    register: { fa: 'ثبت و صدور حساب', en: 'Register & Issue Account' },
    cancel: { fa: 'انصراف', en: 'Cancel' },
    edit: { fa: 'ویرایش', en: 'Edit' },
    delete: { fa: 'حذف', en: 'Delete' },
    save: { fa: 'ذخیره', en: 'Save' },
    editUser: { fa: 'ویرایش کاربر', en: 'Edit User' },
    registerSuccess: { fa: 'حساب کاربری با موفقیت ایجاد شد', en: 'User registered successfully' },
    updateSuccess: { fa: 'اطلاعات کاربر با موفقیت به‌روزرسانی و همگام‌سازی شد', en: 'User updated successfully' },
    deleteSuccess: { fa: 'کاربر با موفقیت غیرفعال شد', en: 'User deactivated successfully' },
    error: { fa: 'خطا در عملیات', en: 'Operation failed' },
    passwordHint: { fa: 'حداقل ۶ کاراکتر', en: 'At least 6 characters' },
    userCanLogin: { fa: 'توجه: این حساب به صورت محلی در پایگاه داده امن ایجاد می‌شود و آماده ورود است.', en: 'User can login with this email and password' },
    selectOrganization: { fa: 'انتخاب سازمان', en: 'Select Organization' },
    noOrganization: { fa: 'بدون سازمان', en: 'No Organization' },
  };

  const t = (key: keyof typeof translations) => translations[key][language];

  useEffect(() => {
    fetchUsers();
    fetchOrganizations();
  }, []);

  const fetchOrganizations = async () => {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .select('id, name, code')
        .eq('active', true)
        .order('name');

      if (error) throw error;
      setOrganizations(data || []);
    } catch (error: any) {
      console.error('Error fetching organizations:', error.message);
    }
  };

  const fetchUsers = async () => {
    try {
      setLoading(true);
      
      // Fetch all user profiles
      const { data: profiles, error: profilesError } = await supabase
        .from('user_profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (profilesError) throw profilesError;

      // Fetch all user roles
      const { data: userRoles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id, role');

      if (rolesError) throw rolesError;

      // Fetch organizations for mapping
      const { data: orgs } = await supabase
        .from('organizations')
        .select('id, name');

      const orgMap = new Map(orgs?.map(o => [o.id, o.name]) || []);

      // Merge profiles with roles and organization names
      const usersWithRoles = profiles?.map(profile => ({
        ...profile,
        role: userRoles?.find(r => r.user_id === profile.user_id)?.role || 'viewer' as AppRole,
        organization_name: profile.organization_id ? orgMap.get(profile.organization_id) : undefined
      })) || [];

      setUsers(usersWithRoles);
    } catch (error: any) {
      toast({
        title: t('error'),
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterUser = async () => {
    // Validate input using Zod schema
    const validationResult = userRegisterSchema.safeParse({
      email: registerEmail,
      password: registerPassword,
      name: registerName,
      department: registerDepartment || undefined,
      phone: registerPhone || undefined,
      role: registerRole
    });

    if (!validationResult.success) {
      const errorMessage = validationResult.error.errors[0].message;
      toast({
        title: t('error'),
        description: errorMessage,
        variant: 'destructive',
      });
      return;
    }

    try {
      setRegisterLoading(true);

      const validatedData = validationResult.data;

      // Local-first: create user directly in the local DB.
      const { adminCreateUser } = await import('@/lib/localAuth');
      const { error, recoveryCode } = await adminCreateUser({
        email: validatedData.email,
        password: validatedData.password,
        name: validatedData.name,
        department: validatedData.department || null,
        phone: validatedData.phone || null,
        role: validatedData.role as any,
        organization_id: registerOrganization || null,
      });

      if (error) {
        let msg = error.message || 'خطا در ثبت کاربر';
        if (msg === 'already registered') {
          msg = 'این ایمیل قبلاً در سیستم ثبت شده است.';
        }
        throw new Error(msg);
      }

      // Store created credentials to show in the ticket modal
      setCreatedCredentials({
        name: validatedData.name,
        email: validatedData.email,
        password: registerPassword,
        recoveryCode: recoveryCode || '',
      });

      setInviteDialogOpen(false);
      setCredentialsDialogOpen(true);

      toast({
        title: t('registerSuccess'),
        description: language === 'fa' 
          ? `کاربر ${validatedData.name} با موفقیت در سیستم ثبت شد.`
          : `User ${validatedData.name} registered successfully.`,
      });

      setRegisterEmail('');
      setRegisterPassword('');
      setRegisterName('');
      setRegisterDepartment('');
      setRegisterPhone('');
      setRegisterRole('viewer');
      setRegisterOrganization('');
      fetchUsers();
    } catch (error: any) {
      toast({
        title: t('error'),
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setRegisterLoading(false);
    }
  };

  const handleUpdateUser = async () => {
    if (!selectedUser) return;

    // Validate input using Zod schema
    const validationResult = userUpdateSchema.safeParse({
      name: selectedUser.name,
      department: selectedUser.department,
      role: selectedUser.role || 'viewer'
    });

    if (!validationResult.success) {
      const errorMessage = validationResult.error.errors[0].message;
      toast({
        title: t('error'),
        description: errorMessage,
        variant: 'destructive',
      });
      return;
    }

    try {
      const validatedData = validationResult.data;

      // 1. Update user_profiles
      const { error: profileError } = await supabase
        .from('user_profiles')
        .update({
          name: validatedData.name,
          department: validatedData.department,
          active: selectedUser.active,
          organization_id: selectedUser.organization_id,
        })
        .eq('user_id', selectedUser.user_id);

      if (profileError) throw profileError;

      // 2. Synchronize active state and basic info with local_users table in IndexedDB
      const { error: localUsersError } = await supabase
        .from('local_users')
        .update({
          active: selectedUser.active,
          name: validatedData.name,
          department: validatedData.department,
          organization_id: selectedUser.organization_id,
        })
        .eq('id', selectedUser.user_id);

      if (localUsersError) throw localUsersError;

      // 3. Delete existing role
      await supabase
        .from('user_roles')
        .delete()
        .eq('user_id', selectedUser.user_id);

      // 4. Insert new role
      const { error: roleError } = await supabase
        .from('user_roles')
        .insert({
          user_id: selectedUser.user_id,
          role: validatedData.role,
        });

      if (roleError) throw roleError;

      toast({
        title: t('updateSuccess'),
      });

      setEditDialogOpen(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (error: any) {
      toast({
        title: t('error'),
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm(language === 'fa' ? 'آیا مطمئن هستید که می‌خواهید این کاربر را غیرفعال کنید؟' : 'Are you sure you want to deactivate this user?')) return;

    try {
      // 1. Deactivate in user_profiles
      const { error: profileError } = await supabase
        .from('user_profiles')
        .update({ active: false })
        .eq('user_id', userId);

      if (profileError) throw profileError;

      // 2. Fully sync and deactivate in local_users as well so they cannot log in!
      const { error: localError } = await supabase
        .from('local_users')
        .update({ active: false })
        .eq('id', userId);

      if (localError) throw localError;

      toast({
        title: t('deleteSuccess'),
      });

      fetchUsers();
    } catch (error: any) {
      toast({
        title: t('error'),
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast({
      title: language === 'fa' ? 'کپی شد' : 'Copied',
      description: language === 'fa' ? 'اطلاعات با موفقیت در حافظه موقت کپی شد.' : 'Credentials copied to clipboard.',
    });
    setTimeout(() => setCopied(false), 2000);
  };

  const getFullCredentialsString = () => {
    if (!createdCredentials) return '';
    return `حساب کاربری جدید سیستم HSE:\nنام: ${createdCredentials.name}\nایمیل: ${createdCredentials.email}\nرمز عبور: ${createdCredentials.password}\nکد بازیابی: ${createdCredentials.recoveryCode}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-card p-4 rounded-xl border border-border/50 shadow-sm">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t('title')}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {language === 'fa' 
              ? 'کاربران سیستم را مدیریت کرده، دسترسی‌های آن‌ها را تغییر داده یا کاربر جدید تعریف نمایید.'
              : 'Manage system users, adjust access permissions, and provision new user accounts.'}
          </p>
        </div>
        <Dialog open={inviteDialogOpen} onOpenChange={setInviteDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm hover:scale-[1.01] transition-all">
              <UserPlus className="h-4 w-4 ml-2" />
              {t('registerUser')}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-primary" />
                {t('registerUser')}
              </DialogTitle>
              <DialogDescription>
                {t('userCanLogin')}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="font-medium text-sm flex items-center gap-1.5">
                  <Mail className="w-4 h-4 text-muted-foreground" />
                  {t('email')} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={registerEmail}
                  onChange={(e) => setRegisterEmail(e.target.value)}
                  placeholder="user@example.com"
                  className="text-left font-sans"
                  dir="ltr"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="font-medium text-sm flex items-center gap-1.5">
                  <Key className="w-4 h-4 text-muted-foreground" />
                  {t('password')} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="password"
                  type="password"
                  value={registerPassword}
                  onChange={(e) => setRegisterPassword(e.target.value)}
                  placeholder="••••••••"
                  className="text-left font-sans"
                  dir="ltr"
                />
                <p className="text-xs text-muted-foreground">{t('passwordHint')}</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="name" className="font-medium text-sm flex items-center gap-1.5">
                  <User className="w-4 h-4 text-muted-foreground" />
                  {t('name')} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="name"
                  value={registerName}
                  onChange={(e) => setRegisterName(e.target.value)}
                  placeholder="مثال: حمید رفیعیان"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone" className="font-medium text-sm flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-muted-foreground" />
                  {t('phone')}
                </Label>
                <Input
                  id="phone"
                  type="tel"
                  value={registerPhone}
                  onChange={(e) => setRegisterPhone(e.target.value)}
                  placeholder="09123456789"
                  className="text-left font-sans"
                  dir="ltr"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="department" className="font-medium text-sm flex items-center gap-1.5">
                  <Building className="w-4 h-4 text-muted-foreground" />
                  {t('department')}
                </Label>
                <Select value={registerDepartment} onValueChange={setRegisterDepartment}>
                  <SelectTrigger className="w-full bg-background border-border">
                    <SelectValue placeholder={language === 'fa' ? 'انتخاب بخش کاری' : 'Select Department'} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="خط قدیم">خط قدیم</SelectItem>
                    <SelectItem value="خط جدید">خط جدید</SelectItem>
                    <SelectItem value="نورد سرد">نورد سرد</SelectItem>
                    <SelectItem value="اسیدشویی">اسیدشویی</SelectItem>
                    <SelectItem value="ماشین سازی">ماشین سازی</SelectItem>
                    <SelectItem value="جوشکاری">جوشکاری</SelectItem>
                    <SelectItem value="شیت کن">شیت کن</SelectItem>
                    <SelectItem value="تاسیسات">تاسیسات</SelectItem>
                    <SelectItem value="تعمیرات">تعمیرات</SelectItem>
                    <SelectItem value="اداری">اداری</SelectItem>
                    <SelectItem value="HSE">HSE</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="role" className="font-medium text-sm flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-muted-foreground" />
                  {t('role')} <span className="text-destructive">*</span>
                </Label>
                <Select value={registerRole} onValueChange={(value) => setRegisterRole(value as AppRole)}>
                  <SelectTrigger className="w-full bg-background border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label[language]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="organization" className="font-medium text-sm flex items-center gap-1.5">
                  <Building className="w-4 h-4 text-muted-foreground" />
                  {t('organization')}
                </Label>
                <Select value={registerOrganization} onValueChange={setRegisterOrganization}>
                  <SelectTrigger className="w-full bg-background border-border">
                    <SelectValue placeholder={t('selectOrganization')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">{t('noOrganization')}</SelectItem>
                    {organizations.map((org) => (
                      <SelectItem key={org.id} value={org.id}>
                        {org.name} ({org.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2 justify-end pt-4 border-t border-border/50">
                <Button variant="outline" onClick={() => setInviteDialogOpen(false)}>
                  {t('cancel')}
                </Button>
                <Button onClick={handleRegisterUser} disabled={registerLoading} className="bg-primary text-primary-foreground">
                  {registerLoading && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                  {t('register')}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Users table card */}
      <div className="bg-card border border-border/50 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="font-semibold text-right">{t('name')}</TableHead>
                <TableHead className="font-semibold text-right">{t('email')}</TableHead>
                <TableHead className="font-semibold text-right">{t('organization')}</TableHead>
                <TableHead className="font-semibold text-right">{t('department')}</TableHead>
                <TableHead className="font-semibold text-center">{t('role')}</TableHead>
                <TableHead className="font-semibold text-center">{t('active')}</TableHead>
                <TableHead className="font-semibold text-left pl-6">{t('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-10 text-muted-foreground">
                    هیچ کاربری در سیستم یافت نشد.
                  </TableCell>
                </TableRow>
              ) : (
                users.map((user) => (
                  <TableRow key={user.id} className="hover:bg-muted/30 transition-colors">
                    <TableCell className="font-medium py-3.5">{user.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{user.email}</TableCell>
                    <TableCell>{user.organization_name || '-'}</TableCell>
                    <TableCell>{user.department || '-'}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={`${getRoleBadgeStyles(user.role)} py-0.5 px-2 font-normal rounded-md border shadow-2xs`}>
                        {roles.find(r => r.value === user.role)?.label[language]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant={user.active ? 'default' : 'secondary'} className={user.active ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-0' : 'bg-slate-100 dark:bg-slate-800 text-muted-foreground border-0'}>
                        {user.active ? t('active') : t('inactive')}
                      </Badge>
                    </TableCell>
                    <TableCell className="pl-6 py-2">
                      <div className="flex gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-primary hover:bg-muted"
                          onClick={() => {
                            setSelectedUser(user);
                            setEditDialogOpen(true);
                          }}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          onClick={() => handleDeleteUser(user.user_id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Edit User Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <Edit className="w-5 h-5 text-primary" />
              {t('editUser')}
            </DialogTitle>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label className="font-medium text-sm">{t('name')}</Label>
                <Input
                  value={selectedUser.name}
                  onChange={(e) => setSelectedUser({ ...selectedUser, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label className="font-medium text-sm">{t('department')}</Label>
                <Input
                  value={selectedUser.department || ''}
                  onChange={(e) => setSelectedUser({ ...selectedUser, department: e.target.value })}
                  placeholder="مثال: خط جدید"
                />
              </div>
              <div className="space-y-2">
                <Label className="font-medium text-sm">{t('organization')}</Label>
                <Select
                  value={selectedUser.organization_id || ''}
                  onValueChange={(value) => setSelectedUser({ ...selectedUser, organization_id: value || null })}
                >
                  <SelectTrigger className="w-full bg-background border-border">
                    <SelectValue placeholder={t('selectOrganization')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">{t('noOrganization')}</SelectItem>
                    {organizations.map((org) => (
                      <SelectItem key={org.id} value={org.id}>
                        {org.name} ({org.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="font-medium text-sm">{t('role')}</Label>
                <Select
                  value={selectedUser.role}
                  onValueChange={(value) => setSelectedUser({ ...selectedUser, role: value as AppRole })}
                >
                  <SelectTrigger className="w-full bg-background border-border">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label[language]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2.5 p-3 bg-muted/40 rounded-lg border border-border/50">
                <input
                  type="checkbox"
                  id="active"
                  className="rounded border-gray-300 text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                  checked={selectedUser.active || false}
                  onChange={(e) => setSelectedUser({ ...selectedUser, active: e.target.checked })}
                />
                <Label htmlFor="active" className="cursor-pointer font-medium text-sm flex-1">{t('active')}</Label>
              </div>
              <div className="flex gap-2 justify-end pt-4 border-t border-border/50">
                <Button variant="outline" onClick={() => setEditDialogOpen(false)}>
                  {t('cancel')}
                </Button>
                <Button onClick={handleUpdateUser} className="bg-primary text-primary-foreground">
                  {t('save')}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Visually stunning Credentials display Dialog */}
      <Dialog open={credentialsDialogOpen} onOpenChange={setCredentialsDialogOpen}>
        <DialogContent className="max-w-md bg-slate-50 dark:bg-zinc-950 border border-border/50">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-6 h-6" />
              {language === 'fa' ? 'حساب کاربری صادر شد!' : 'Account Issued Successfully!'}
            </DialogTitle>
            <DialogDescription className="text-sm">
              {language === 'fa' 
                ? 'لطفاً کارت اطلاعات ورود زیر را کپی کرده و در اختیار کاربر قرار دهید. به دلیل حفظ امنیت، کد بازیابی برای بار دوم قابل نمایش نخواهد بود.'
                : 'Please copy the credentials card below for the user. For safety reasons, the recovery code is only shown once.'}
            </DialogDescription>
          </DialogHeader>
          
          {createdCredentials && (
            <div className="mt-4 space-y-4">
              {/* Virtual ticket / credentials card */}
              <div className="relative overflow-hidden bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-sm space-y-3.5">
                {/* Visual decorative circles to resemble a ticket */}
                <div className="absolute -left-3 top-1/2 transform -translate-y-1/2 w-6 h-6 bg-slate-50 dark:bg-zinc-950 rounded-full border-r border-slate-200 dark:border-zinc-800" />
                <div className="absolute -right-3 top-1/2 transform -translate-y-1/2 w-6 h-6 bg-slate-50 dark:bg-zinc-950 rounded-full border-l border-slate-200 dark:border-zinc-800" />
                
                <div className="flex justify-between items-center border-b border-dashed border-slate-200 dark:border-zinc-800 pb-3">
                  <span className="text-xs font-bold text-muted-foreground tracking-wider uppercase">
                    {language === 'fa' ? 'کارت ورود کاربر سیستم HSE' : 'HSE SYSTEM ID CARD'}
                  </span>
                  <Badge variant="outline" className="bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 border-emerald-200/50">
                    {language === 'fa' ? 'آماده ورود' : 'ACTIVE'}
                  </Badge>
                </div>

                <div className="grid grid-cols-3 gap-2 text-sm pt-2">
                  <span className="text-muted-foreground">{language === 'fa' ? 'نام کاربر:' : 'Name:'}</span>
                  <span className="col-span-2 font-semibold text-right">{createdCredentials.name}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-sm">
                  <span className="text-muted-foreground">{language === 'fa' ? 'ایمیل (کاربری):' : 'Email:'}</span>
                  <span className="col-span-2 font-mono text-xs text-right truncate" dir="ltr">{createdCredentials.email}</span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-sm">
                  <span className="text-muted-foreground">{language === 'fa' ? 'رمز عبور:' : 'Password:'}</span>
                  <span className="col-span-2 font-mono text-xs text-right font-bold text-slate-800 dark:text-slate-200" dir="ltr">{createdCredentials.password}</span>
                </div>

                <div className="border-t border-dashed border-slate-200 dark:border-zinc-800 pt-3 mt-2 grid grid-cols-3 gap-2 text-sm">
                  <span className="text-amber-600 dark:text-amber-400 font-medium flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    {language === 'fa' ? 'کد بازیابی:' : 'Recovery:'}
                  </span>
                  <span className="col-span-2 font-mono text-xs text-right font-bold text-amber-600 dark:text-amber-400 select-all" dir="ltr">
                    {createdCredentials.recoveryCode}
                  </span>
                </div>

                <p className="text-[10px] text-muted-foreground text-center mt-3 border-t border-slate-100 dark:border-zinc-800/50 pt-2 flex items-center justify-center gap-1">
                  <AlertCircle className="w-3 h-3 text-amber-500" />
                  {language === 'fa' 
                    ? 'این کد بازیابی محلی برای بازنشانی رمز عبور در حالت آفلاین کاربرد دارد.'
                    : 'This local recovery code is used to reset passwords when completely offline.'}
                </p>
              </div>

              <div className="flex gap-2.5 justify-end">
                <Button 
                  variant="outline" 
                  onClick={() => copyToClipboard(getFullCredentialsString())} 
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                  {language === 'fa' ? 'کپی تمام اطلاعات' : 'Copy All'}
                </Button>
                <Button 
                  onClick={() => setCredentialsDialogOpen(false)} 
                  className="flex-1 sm:flex-initial bg-primary text-primary-foreground"
                >
                  {language === 'fa' ? 'بستن کارت' : 'Close Card'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

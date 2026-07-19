import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertTriangle, FileText, Activity, Users, TrendingUp, BarChart3 } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import SafetyKPICharts from './SafetyKPICharts';

interface DashboardContentProps {
  incidents: any[];
  trainings: any[];
  ergonomicAssessments: any[];
  workPermits: any[];
  healthExaminations: any[];
  dailyReports?: any[];
}

const DashboardContent: React.FC<DashboardContentProps> = ({ 
  incidents, 
  trainings, 
  ergonomicAssessments, 
  workPermits, 
  healthExaminations,
  dailyReports = []
}) => {
  // Calculate real stats from data
  const activePermits = workPermits.filter(p => p.status === 'تایید شده' || p.status === 'در انتظار تایید').length;
  const totalParticipants = trainings.reduce((sum, t) => sum + (t.attendance_count || 0), 0);

  const statsData = [
    { name: 'حوادث ثبت شده', value: incidents.length, icon: AlertTriangle, color: 'hse-danger' },
    { name: 'مجوزهای کار', value: workPermits.length, icon: FileText, color: 'hse-info' },
    { name: 'ارزیابی‌های ارگونومی', value: ergonomicAssessments.length, icon: Activity, color: 'hse-warning' },
    { name: 'شرکت‌کنندگان آموزش', value: totalParticipants, icon: Users, color: 'hse-success' }
  ];

  // Process incident data for monthly trend chart
  const incidentTrendData = (() => {
    const months = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
    const monthCounts: Record<string, number> = {};
    
    incidents.forEach(incident => {
      if (incident.date) {
        const date = new Date(incident.date);
        const monthIndex = date.getMonth();
        const monthName = months[monthIndex];
        monthCounts[monthName] = (monthCounts[monthName] || 0) + 1;
      }
    });

    // Return last 6 months with data or zeros
    return months.slice(0, 6).map(month => ({
      month,
      incidents: monthCounts[month] || 0
    }));
  })();

  // Process incident types for bar chart
  const incidentTypeData = (() => {
    const typeCounts: Record<string, number> = {};
    incidents.forEach(incident => {
      const type = incident.type || 'نامشخص';
      typeCounts[type] = (typeCounts[type] || 0) + 1;
    });
    return Object.entries(typeCounts).map(([type, count]) => ({ type, count }));
  })();

  // Get recent activities from real data
  const recentActivities = [
    ...incidents.slice(0, 2).map(i => ({
      type: 'incident',
      title: `${i.type} در ${i.location}`,
      time: i.date,
      status: 'danger'
    })),
    ...workPermits.slice(0, 2).map(p => ({
      type: 'permit',
      title: `${p.type} - ${p.status}`,
      time: p.date,
      status: p.status === 'تایید شده' ? 'success' : 'warning'
    })),
    ...trainings.slice(0, 2).map(t => ({
      type: 'training',
      title: t.training_title,
      time: t.training_date,
      status: 'info'
    }))
  ].slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Safety KPIs (FSI / LTIFR / TRIR / SR / Near-Miss / Audits) */}
      <SafetyKPICharts incidents={incidents} dailyReports={dailyReports} />

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {statsData.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <Card key={index} className="shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1 bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border-white/20 dark:border-slate-700/50 overflow-hidden relative group">
              <div className={`absolute top-0 right-0 w-32 h-32 bg-${stat.color}/10 rounded-full blur-3xl -mr-10 -mt-10 transition-all group-hover:bg-${stat.color}/20`} />
              <CardContent className="p-6 relative z-10">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-1">{stat.name}</p>
                    <p className="text-3xl font-extrabold text-slate-800 dark:text-white tracking-tight">{stat.value}</p>
                  </div>
                  <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br from-${stat.color}/20 to-${stat.color}/5 flex items-center justify-center shadow-inner`}>
                    <Icon className={`w-7 h-7 text-${stat.color} drop-shadow-sm`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <Card className="shadow-xl bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border-white/20 dark:border-slate-700/50">
          <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-700/50">
            <CardTitle className="flex items-center gap-3 text-lg font-bold text-slate-800 dark:text-white">
              <div className="p-2 bg-primary/10 rounded-lg">
                <TrendingUp className="w-5 h-5 text-primary" />
              </div>
              روند حوادث ماهانه
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="h-80">
              {incidentTrendData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={incidentTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#64748b' }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b' }} dx={-10} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} cursor={{ stroke: '#cbd5e1', strokeWidth: 1, strokeDasharray: '5 5' }} />
                    <Line type="monotone" dataKey="incidents" stroke="hsl(var(--primary))" strokeWidth={4} dot={{ r: 4, fill: "hsl(var(--primary))", strokeWidth: 2, stroke: "#fff" }} activeDot={{ r: 6, strokeWidth: 0 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 font-medium">
                  داده‌ای برای نمایش وجود ندارد
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="shadow-xl bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border-white/20 dark:border-slate-700/50">
          <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-700/50">
            <CardTitle className="flex items-center gap-3 text-lg font-bold text-slate-800 dark:text-white">
              <div className="p-2 bg-indigo-500/10 rounded-lg">
                <BarChart3 className="w-5 h-5 text-indigo-500" />
              </div>
              انواع حوادث
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="h-80">
              {incidentTypeData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={incidentTypeData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="type" axisLine={false} tickLine={false} tick={{ fill: '#64748b' }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#64748b' }} dx={-10} />
                    <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} cursor={{ fill: '#f1f5f9' }} />
                    <Bar dataKey="count" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-slate-400 font-medium">
                  داده‌ای برای نمایش وجود ندارد
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activities */}
      <Card className="shadow-xl bg-white/50 dark:bg-slate-800/50 backdrop-blur-xl border-white/20 dark:border-slate-700/50 mb-10">
        <CardHeader className="pb-2 border-b border-slate-100 dark:border-slate-700/50">
          <CardTitle className="text-lg font-bold text-slate-800 dark:text-white">فعالیت‌های اخیر</CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          <div className="space-y-4">
            {recentActivities.length > 0 ? (
              recentActivities.map((activity, index) => (
                <div key={index} className="flex items-center gap-4 p-4 rounded-xl bg-white dark:bg-slate-800 shadow-sm border border-slate-100 dark:border-slate-700 hover:shadow-md transition-shadow group">
                  <div className={`w-3 h-3 rounded-full bg-${activity.status === 'success' ? 'emerald' : activity.status === 'warning' ? 'amber' : activity.status === 'danger' ? 'rose' : 'blue'}-500 shadow-[0_0_8px_rgba(0,0,0,0.2)] group-hover:scale-125 transition-transform`}></div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{activity.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">{activity.time}</p>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-10 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                <p className="text-slate-400 font-medium">فعالیتی ثبت نشده است</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default DashboardContent;

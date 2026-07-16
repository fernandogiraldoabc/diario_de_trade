import { useGetAdminStats, useListAllEnrollments } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { BookOpen, Users, GraduationCap, Layout } from "lucide-react";

export default function AdminDashboard() {
  const { data: stats, isLoading: statsLoading } = useGetAdminStats();
  const { data: enrollments, isLoading: enrollmentsLoading } = useListAllEnrollments();

  if (statsLoading) {
    return (
      <div className="p-8 space-y-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
      </div>
    );
  }

  const recentEnrollments = enrollments?.slice(0, 5) || [];

  return (
    <div className="p-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Overview</h1>
          <p className="text-muted-foreground mt-1">Here's what's happening across your platform.</p>
        </div>
        <div className="flex gap-3">
          <Button asChild variant="outline">
            <Link href="/admin/students">View Students</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/courses">Manage Courses</Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card className="hover-elevate transition-all border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Courses</CardTitle>
            <BookOpen className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats?.totalCourses || 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {stats?.publishedCourses || 0} published
            </p>
          </CardContent>
        </Card>
        
        <Card className="hover-elevate transition-all border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Students</CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats?.totalStudents || 0}</div>
          </CardContent>
        </Card>

        <Card className="hover-elevate transition-all border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Enrollments</CardTitle>
            <GraduationCap className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats?.totalEnrollments || 0}</div>
          </CardContent>
        </Card>

        <Card className="hover-elevate transition-all border-border/60">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Materials</CardTitle>
            <Layout className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats?.totalMaterials || 0}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-2 border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="font-serif">Recent Enrollments</CardTitle>
          </CardHeader>
          <CardContent>
            {enrollmentsLoading ? (
              <Skeleton className="h-[200px] w-full" />
            ) : recentEnrollments.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No enrollments yet.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Student</TableHead>
                    <TableHead>Course</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="w-[150px]">Progress</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentEnrollments.map((env) => (
                    <TableRow key={env.id}>
                      <TableCell className="font-medium">
                        {env.studentName || env.studentEmail || "Unknown"}
                      </TableCell>
                      <TableCell>{env.courseTitle}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {format(new Date(env.enrolledAt), "MMM d, yyyy")}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Progress value={env.progressPercent} className="h-2 flex-1" />
                          <span className="text-xs font-medium w-8 text-right">{Math.round(env.progressPercent)}%</span>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="bg-primary/5 border-primary/20 shadow-none">
          <CardHeader>
            <CardTitle className="font-serif text-primary">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild variant="outline" className="w-full justify-start bg-background hover:border-primary/50">
              <Link href="/admin/courses">
                <BookOpen className="mr-2 h-4 w-4 text-primary" /> Create New Course
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start bg-background hover:border-primary/50">
              <Link href="/admin/students">
                <Users className="mr-2 h-4 w-4 text-primary" /> View All Students
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

import { useListAllEnrollments } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { Search, Users } from "lucide-react";
import { useState } from "react";

export default function AdminStudents() {
  const { data: enrollments, isLoading } = useListAllEnrollments();
  const [search, setSearch] = useState("");

  const filtered = enrollments?.filter(e => {
    const term = search.toLowerCase();
    const name = (e.studentName || "").toLowerCase();
    const email = (e.studentEmail || "").toLowerCase();
    const course = (e.courseTitle || "").toLowerCase();
    return name.includes(term) || email.includes(term) || course.includes(term);
  });

  if (isLoading) {
    return (
      <div className="p-8 space-y-8">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-[400px] w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/50 pb-6">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Students</h1>
          <p className="text-muted-foreground mt-1">Track student progress across all courses.</p>
        </div>
        
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search students or courses..." 
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-background"
          />
        </div>
      </div>

      <div className="border border-border/60 rounded-xl overflow-hidden bg-card shadow-sm">
        <Table>
          <TableHeader className="bg-secondary/30">
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Course</TableHead>
              <TableHead>Enrolled</TableHead>
              <TableHead className="w-[200px]">Progress</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="h-40 text-center">
                  <Users className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                  <p className="text-muted-foreground">No students found matching your search.</p>
                </TableCell>
              </TableRow>
            ) : (
              filtered?.map(env => (
                <TableRow key={env.id}>
                  <TableCell>
                    <div className="font-medium text-foreground">{env.studentName || "Unnamed Student"}</div>
                    <div className="text-xs text-muted-foreground">{env.studentEmail}</div>
                  </TableCell>
                  <TableCell className="font-medium text-primary">{env.courseTitle}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {format(new Date(env.enrolledAt), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Progress value={env.progressPercent} className="h-2 flex-1" />
                      <span className="text-xs font-medium w-9 text-right text-muted-foreground">
                        {Math.round(env.progressPercent)}%
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/types/database";

export type Project = Tables<"projects">;

export async function getProjects(): Promise<Project[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("projects")
    .select("*")
    .order("archived", { ascending: true })
    .order("position", { ascending: true });

  if (error) throw error;
  return data;
}

export async function getActiveProjects(): Promise<Project[]> {
  const projects = await getProjects();
  return projects.filter((project) => !project.archived);
}

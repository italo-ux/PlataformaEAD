import { apiFetch } from "./api";
import type { AchievementFilter, AchievementsResponse } from "../types/studentDashboard";

export const studentDashboardService = {
  async getAchievements(filter: AchievementFilter = "todas"): Promise<AchievementsResponse> {
    const response = await apiFetch(`/aluno/conquistas?filter=${encodeURIComponent(filter)}`);
    if (!response.ok) throw new Error("Não foi possível carregar as conquistas.");
    return response.json();
  },
};

export default studentDashboardService;

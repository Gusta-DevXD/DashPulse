import { z } from "zod";
import { mes } from "../../../shared/validation/mes.js";

// ?mes=2026-12; sem o parâmetro, o mês atual
export const FiltroCalendarioSchema = z.object({ mes });

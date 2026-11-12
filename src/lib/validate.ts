import { z } from "zod";

export const isUuid = (v: string) => z.uuid().safeParse(v).success;

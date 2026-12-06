-- AI videoklipy z fotek (Runway). Výstup je vždy vizualizace se štítkem.
-- Funkce start_clip(p_media, p_mode) a finish_clip(p_job, p_path) mají stejnou logiku jako
-- start_staging / finish_staging (typ 'ai_clip', provider 'runway', cena pricing_rules.ai_clip = 5 kreditů,
-- štítek: mode 'build' = 'Ilustrativní návrh – ne skutečný stav', jinak 'Vizualizace – AI animace fotografie').
-- get_share je upravený tak, aby výstupy 'ai_clip' ukázal klientovi jako video.
insert into pricing_rules (action, credits) values ('ai_clip', 5) on conflict (action) do nothing;

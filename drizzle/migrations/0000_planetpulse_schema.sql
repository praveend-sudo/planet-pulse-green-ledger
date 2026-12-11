
CREATE TYPE public.app_role AS ENUM ('admin','esg_head','data_owner','checker');

CREATE TABLE public.organisations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, currency text NOT NULL DEFAULT 'LKR', fiscal_year_start text NOT NULL DEFAULT '01-01', timezone text NOT NULL DEFAULT 'Asia/Colombo', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.entities (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL, type text NOT NULL CHECK (type IN ('branch','department','bank')), region text, active boolean NOT NULL DEFAULT true);
CREATE TABLE public.profiles (user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, full_name text NOT NULL DEFAULT '', email text, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE(user_id, role));
CREATE TABLE public.segments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, pillar text NOT NULL CHECK (pillar IN ('E','S','G')), owner_department text, description text, sort int NOT NULL DEFAULT 0);
CREATE TABLE public.kpis (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, name text NOT NULL, pillar text NOT NULL, unit text NOT NULL, frequency text NOT NULL DEFAULT 'quarterly', framework_mapping text, entry_level text NOT NULL CHECK (entry_level IN ('branch','bank')), segment_id uuid REFERENCES public.segments(id), guidance_what text, guidance_where text, guidance_example text, min_value numeric, max_value numeric, variance_threshold_pct numeric NOT NULL DEFAULT 30, aggregation text NOT NULL DEFAULT 'sum', active boolean NOT NULL DEFAULT true);
CREATE INDEX kpis_segment_idx ON public.kpis(segment_id);
CREATE TABLE public.assignments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, segment_id uuid NOT NULL REFERENCES public.segments(id) ON DELETE CASCADE, entity_id uuid REFERENCES public.entities(id), role_in_segment text NOT NULL CHECK (role_in_segment IN ('data_owner','checker')));
CREATE INDEX assignments_user_idx ON public.assignments(user_id, segment_id);
CREATE INDEX assignments_segment_idx ON public.assignments(segment_id);
CREATE TABLE public.periods (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), label text NOT NULL UNIQUE, start_date date NOT NULL, end_date date NOT NULL, due_date date, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')));
CREATE TABLE public.data_points (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), kpi_id uuid NOT NULL REFERENCES public.kpis(id), entity_id uuid NOT NULL REFERENCES public.entities(id), period_id uuid NOT NULL REFERENCES public.periods(id), value numeric, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','rejected')), comment text, source text NOT NULL DEFAULT 'manual', entered_by uuid, entered_at timestamptz DEFAULT now(), submitted_at timestamptz, reviewed_by uuid, reviewed_at timestamptz, review_comment text, UNIQUE(kpi_id, entity_id, period_id));
CREATE INDEX dp_period_idx ON public.data_points(period_id, status);
CREATE INDEX dp_entity_idx ON public.data_points(entity_id);
CREATE TABLE public.evidence_files (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), data_point_id uuid REFERENCES public.data_points(id), green_loan_id uuid, storage_path text NOT NULL, file_name text NOT NULL, uploaded_by uuid, uploaded_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ef_dp_idx ON public.evidence_files(data_point_id);
CREATE INDEX ef_gl_idx ON public.evidence_files(green_loan_id);
CREATE TABLE public.taxonomy_categories (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE);
CREATE TABLE public.green_loans (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), loan_ref text NOT NULL, borrower text NOT NULL, sector text, purpose text, taxonomy_category text, eligibility text NOT NULL DEFAULT 'needs_evidence' CHECK (eligibility IN ('eligible','not_eligible','needs_evidence')), amount_granted_lkr_mn numeric NOT NULL DEFAULT 0, outstanding_lkr_mn numeric NOT NULL DEFAULT 0, grant_date date, period_id uuid NOT NULL REFERENCES public.periods(id), tagged_by uuid, status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','rejected')), reviewed_by uuid, reviewed_at timestamptz, review_comment text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(loan_ref, period_id));
CREATE INDEX gl_period_idx ON public.green_loans(period_id);
CREATE TABLE public.emission_factors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), key text NOT NULL UNIQUE, name text NOT NULL, unit text NOT NULL, kgco2e_per_unit numeric NOT NULL, scope int NOT NULL, source text, year int);
CREATE TABLE public.audit_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), table_name text NOT NULL, record_id uuid, action text NOT NULL, old_value jsonb, new_value jsonb, user_id uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX audit_record_idx ON public.audit_log(record_id, created_at desc);
CREATE TABLE public.report_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), report_name text NOT NULL, period_label text NOT NULL, generated_by uuid, generated_at timestamptz NOT NULL DEFAULT now(), data jsonb);

-- helper functions
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
CREATE OR REPLACE FUNCTION public.is_lead(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin','esg_head')) $$;
CREATE OR REPLACE FUNCTION public.is_assigned(_user_id uuid, _kpi_id uuid, _entity_id uuid, _role text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.assignments a JOIN public.kpis k ON k.segment_id = a.segment_id
    LEFT JOIN public.entities ae ON ae.id = a.entity_id
    WHERE a.user_id = _user_id AND k.id = _kpi_id AND (_role IS NULL OR a.role_in_segment = _role)
      AND (a.entity_id IS NULL OR a.entity_id = _entity_id OR (k.entry_level = 'bank' AND ae.type = 'department'))
  ) $$;
CREATE OR REPLACE FUNCTION public.in_green_finance(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.assignments a JOIN public.segments s ON s.id=a.segment_id WHERE a.user_id=_user_id AND s.name='Green finance') $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role), public.is_lead(uuid), public.is_assigned(uuid,uuid,uuid,text), public.in_green_finance(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role), public.is_lead(uuid), public.is_assigned(uuid,uuid,uuid,text), public.in_green_finance(uuid) TO authenticated, service_role;

-- grants
GRANT SELECT, INSERT, UPDATE, DELETE ON public.organisations, public.entities, public.profiles, public.user_roles, public.segments, public.kpis, public.assignments, public.periods, public.data_points, public.evidence_files, public.taxonomy_categories, public.green_loans, public.emission_factors, public.audit_log, public.report_runs TO authenticated;
GRANT ALL ON public.organisations, public.entities, public.profiles, public.user_roles, public.segments, public.kpis, public.assignments, public.periods, public.data_points, public.evidence_files, public.taxonomy_categories, public.green_loans, public.emission_factors, public.audit_log, public.report_runs TO service_role;

ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.taxonomy_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.green_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emission_factors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_runs ENABLE ROW LEVEL SECURITY;

-- reference tables: everyone signed-in reads, leads write
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['organisations','entities','segments','kpis','periods','taxonomy_categories','emission_factors','assignments'] LOOP
    EXECUTE format('CREATE POLICY "read %1$s" ON public.%1$I FOR SELECT TO authenticated USING (true)', t);
    EXECUTE format('CREATE POLICY "insert %1$s" ON public.%1$I FOR INSERT TO authenticated WITH CHECK ((select public.is_lead((select auth.uid()))))', t);
    EXECUTE format('CREATE POLICY "update %1$s" ON public.%1$I FOR UPDATE TO authenticated USING ((select public.is_lead((select auth.uid()))))', t);
    EXECUTE format('CREATE POLICY "delete %1$s" ON public.%1$I FOR DELETE TO authenticated USING ((select public.is_lead((select auth.uid()))))', t);
  END LOOP; END $$;

CREATE POLICY "read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "update profiles" ON public.profiles FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')) OR user_id = (select auth.uid()));
CREATE POLICY "read roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.is_lead((select auth.uid()))));
CREATE POLICY "insert roles" ON public.user_roles FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'admin')));
CREATE POLICY "delete roles" ON public.user_roles FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')));

CREATE POLICY "read dp" ON public.data_points FOR SELECT TO authenticated USING ((select public.is_lead((select auth.uid()))) OR public.is_assigned((select auth.uid()), kpi_id, entity_id, NULL));
CREATE POLICY "insert dp" ON public.data_points FOR INSERT TO authenticated WITH CHECK ((select public.is_lead((select auth.uid()))) OR public.is_assigned((select auth.uid()), kpi_id, entity_id, 'data_owner'));
CREATE POLICY "update dp" ON public.data_points FOR UPDATE TO authenticated USING ((select public.is_lead((select auth.uid()))) OR public.is_assigned((select auth.uid()), kpi_id, entity_id, NULL));

CREATE POLICY "read ev" ON public.evidence_files FOR SELECT TO authenticated USING ((select public.is_lead((select auth.uid()))) OR (select public.in_green_finance((select auth.uid()))) OR EXISTS (SELECT 1 FROM public.data_points d WHERE d.id = data_point_id AND public.is_assigned((select auth.uid()), d.kpi_id, d.entity_id, NULL)));
CREATE POLICY "insert ev" ON public.evidence_files FOR INSERT TO authenticated WITH CHECK (uploaded_by = (select auth.uid()));

CREATE POLICY "read gl" ON public.green_loans FOR SELECT TO authenticated USING ((select public.is_lead((select auth.uid()))) OR (select public.in_green_finance((select auth.uid()))));
CREATE POLICY "insert gl" ON public.green_loans FOR INSERT TO authenticated WITH CHECK ((select public.is_lead((select auth.uid()))) OR (select public.in_green_finance((select auth.uid()))));
CREATE POLICY "update gl" ON public.green_loans FOR UPDATE TO authenticated USING ((select public.is_lead((select auth.uid()))) OR (select public.in_green_finance((select auth.uid()))));

CREATE POLICY "read audit" ON public.audit_log FOR SELECT TO authenticated USING (true);
CREATE POLICY "read runs" ON public.report_runs FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert runs" ON public.report_runs FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()),'esg_head')) OR (select public.has_role((select auth.uid()),'admin')));

-- workflow rules for data points
CREATE OR REPLACE FUNCTION public.dp_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); lead boolean; pstatus text;
BEGIN
  IF uid IS NULL THEN RETURN NEW; END IF; -- system / seed
  IF NEW.source = 'green_register' AND TG_OP = 'UPDATE' AND OLD.source = 'green_register' AND current_setting('pp.sync', true) = 'on' THEN RETURN NEW; END IF;
  lead := public.is_lead(uid);
  SELECT status INTO pstatus FROM periods WHERE id = NEW.period_id;
  IF TG_OP = 'INSERT' THEN
    IF pstatus <> 'open' THEN RAISE EXCEPTION 'This reporting period is closed'; END IF;
    IF NEW.status NOT IN ('draft','submitted') THEN RAISE EXCEPTION 'New values start as draft or submitted'; END IF;
    NEW.entered_by := uid; NEW.entered_at := now();
    IF NEW.status = 'submitted' THEN NEW.submitted_at := now(); END IF;
    RETURN NEW;
  END IF;
  IF NEW.status IN ('approved','rejected') AND OLD.status = 'submitted' THEN
    IF OLD.entered_by = uid THEN RAISE EXCEPTION 'You cannot review your own entry'; END IF;
    IF NOT (lead OR public.is_assigned(uid, NEW.kpi_id, NEW.entity_id, 'checker')) THEN RAISE EXCEPTION 'You are not a checker for this segment'; END IF;
    IF NEW.status = 'rejected' AND coalesce(trim(NEW.review_comment),'') = '' THEN RAISE EXCEPTION 'A reason is required to reject'; END IF;
    NEW.value := OLD.value; NEW.reviewed_by := uid; NEW.reviewed_at := now();
    RETURN NEW;
  END IF;
  IF OLD.status = 'approved' THEN
    IF NEW.status = 'draft' AND public.has_role(uid,'esg_head') AND coalesce(trim(NEW.review_comment),'') <> '' THEN NEW.reviewed_by := uid; NEW.reviewed_at := now(); RETURN NEW; END IF;
    RAISE EXCEPTION 'Approved values are read-only';
  END IF;
  -- editing / submitting
  IF pstatus <> 'open' THEN RAISE EXCEPTION 'This reporting period is closed'; END IF;
  IF OLD.status NOT IN ('draft','rejected') THEN RAISE EXCEPTION 'Only draft or rejected values can be edited'; END IF;
  IF NEW.status NOT IN ('draft','submitted') THEN RAISE EXCEPTION 'Invalid status change'; END IF;
  IF NOT (lead OR public.is_assigned(uid, NEW.kpi_id, NEW.entity_id, 'data_owner')) THEN RAISE EXCEPTION 'You are not the data owner for this value'; END IF;
  NEW.entered_by := uid; NEW.entered_at := now();
  IF NEW.status = 'submitted' THEN NEW.submitted_at := now(); END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER dp_guard BEFORE INSERT OR UPDATE ON public.data_points FOR EACH ROW EXECUTE FUNCTION public.dp_guard();

CREATE OR REPLACE FUNCTION public.gl_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN NEW.tagged_by := uid; IF NEW.status NOT IN ('draft','submitted') THEN NEW.status := 'draft'; END IF; RETURN NEW; END IF;
  IF NEW.status IN ('approved','rejected') AND OLD.status = 'submitted' THEN
    IF OLD.tagged_by = uid THEN RAISE EXCEPTION 'You cannot review your own entry'; END IF;
    IF NOT (public.is_lead(uid) OR EXISTS (SELECT 1 FROM assignments a JOIN segments s ON s.id=a.segment_id WHERE a.user_id=uid AND s.name='Green finance' AND a.role_in_segment='checker')) THEN RAISE EXCEPTION 'You are not a checker for green finance'; END IF;
    IF NEW.status = 'rejected' AND coalesce(trim(NEW.review_comment),'') = '' THEN RAISE EXCEPTION 'A reason is required to reject'; END IF;
    NEW.reviewed_by := uid; NEW.reviewed_at := now(); RETURN NEW;
  END IF;
  IF OLD.status = 'approved' THEN RAISE EXCEPTION 'Approved loans are read-only'; END IF;
  IF OLD.status NOT IN ('draft','rejected') THEN RAISE EXCEPTION 'Only draft or rejected loans can be edited'; END IF;
  NEW.tagged_by := uid; RETURN NEW;
END $$;
CREATE TRIGGER gl_guard BEFORE INSERT OR UPDATE ON public.green_loans FOR EACH ROW EXECUTE FUNCTION public.gl_guard();

-- sync E08/E09 when every loan in period approved
CREATE OR REPLACE FUNCTION public.sync_green_kpis(_period uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ho uuid; k8 uuid; k9 uuid; outst numeric; gr numeric;
BEGIN
  IF EXISTS (SELECT 1 FROM green_loans WHERE period_id=_period AND status <> 'approved') THEN RETURN; END IF;
  SELECT id INTO ho FROM entities WHERE code='HO01'; SELECT id INTO k8 FROM kpis WHERE code='E08'; SELECT id INTO k9 FROM kpis WHERE code='E09';
  SELECT coalesce(sum(outstanding_lkr_mn),0), coalesce(sum(amount_granted_lkr_mn),0) INTO outst, gr FROM green_loans WHERE period_id=_period AND eligibility='eligible';
  PERFORM set_config('pp.sync','on',true);
  ALTER TABLE public.data_points DISABLE TRIGGER dp_guard;
  INSERT INTO data_points(kpi_id, entity_id, period_id, value, status, source, comment, reviewed_at, submitted_at) VALUES
    (k8, ho, _period, outst, 'approved', 'green_register', 'Calculated from approved green loan register', now(), now()),
    (k9, ho, _period, gr, 'approved', 'green_register', 'Calculated from approved green loan register', now(), now())
  ON CONFLICT (kpi_id, entity_id, period_id) DO UPDATE SET value=EXCLUDED.value, status='approved', source='green_register', comment=EXCLUDED.comment, reviewed_at=now();
  ALTER TABLE public.data_points ENABLE TRIGGER dp_guard;
END $$;
CREATE OR REPLACE FUNCTION public.gl_after() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN IF NEW.status = 'approved' THEN PERFORM public.sync_green_kpis(NEW.period_id); END IF; RETURN NEW; END $$;
CREATE TRIGGER gl_after AFTER UPDATE ON public.green_loans FOR EACH ROW EXECUTE FUNCTION public.gl_after();

-- audit
CREATE OR REPLACE FUNCTION public.audit_trg() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO audit_log(table_name, record_id, action, old_value, new_value, user_id)
  VALUES (TG_TABLE_NAME, coalesce(NEW.id, OLD.id), TG_OP, CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END, CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END, auth.uid());
  RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER audit_dp AFTER INSERT OR UPDATE ON public.data_points FOR EACH ROW EXECUTE FUNCTION public.audit_trg();
CREATE TRIGGER audit_gl AFTER INSERT OR UPDATE ON public.green_loans FOR EACH ROW EXECUTE FUNCTION public.audit_trg();
CREATE TRIGGER audit_periods AFTER UPDATE ON public.periods FOR EACH ROW EXECUTE FUNCTION public.audit_trg();

-- profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN INSERT INTO public.profiles(user_id, full_name, email) VALUES (NEW.id, coalesce(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1)), NEW.email) ON CONFLICT DO NOTHING; RETURN NEW; END $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- emissions view
CREATE VIEW public.emissions WITH (security_invoker = on) AS
SELECT d.period_id, d.entity_id, k.code AS kpi_code, f.scope, f.name AS factor_name, d.value AS activity, f.kgco2e_per_unit, d.value * f.kgco2e_per_unit / 1000.0 AS tco2e
FROM public.data_points d JOIN public.kpis k ON k.id = d.kpi_id
JOIN public.emission_factors f ON f.key = CASE k.code WHEN 'E01' THEN 'grid' WHEN 'E02' THEN 'diesel' WHEN 'E03' THEN 'petrol' WHEN 'E05' THEN 'paper' WHEN 'E06' THEN 'air' END
WHERE d.status = 'approved';
GRANT SELECT ON public.emissions TO authenticated;

-- SEED reference data
INSERT INTO public.organisations(name) VALUES ('Lanka Commercial Bank PLC (demo)');
INSERT INTO public.entities(code,name,type,region) VALUES
('HO01','Head Office','bank','Western'),('WP01','Colombo Fort','branch','Western'),('WP02','Nugegoda','branch','Western'),('WP03','Negombo','branch','Western'),
('CP01','Kandy','branch','Central'),('SP01','Galle','branch','Southern'),('NW01','Kurunegala','branch','North Western'),('NP01','Jaffna','branch','Northern'),('EP01','Batticaloa','branch','Eastern'),
('D-SUS','Sustainability','department','Western'),('D-FIN','Finance','department','Western'),('D-HR','Human Resources','department','Western'),('D-PF','Premises and Facilities','department','Western'),
('D-CR','Credit','department','Western'),('D-CMP','Compliance','department','Western'),('D-CSR','CSR','department','Western'),('D-IT','IT','department','Western'),('D-RSB','Retail and SME Banking','department','Western');

INSERT INTO public.segments(name,pillar,owner_department,description,sort) VALUES
('Energy and emissions','E','Premises and Facilities','Electricity, generator diesel, fleet fuel and business travel that drive the carbon footprint.',1),
('Resource use and waste','E','Premises and Facilities','Water, paper and recycling across branches.',2),
('Green finance','E','Credit','Green lending tagged to the Sri Lanka Green Finance Taxonomy and E&S screening.',3),
('Financial inclusion','S','Retail and SME Banking','Reach to SME and microfinance customers.',4),
('People and diversity','S','Human Resources','Headcount, diversity, training, turnover and pay.',5),
('Health and safety','S','Human Resources','Workplace incidents.',6),
('Community','S','CSR','Community investment.',7),
('Governance and ethics','G','Compliance','Board, ethics, audit and anti-corruption.',8),
('Data privacy and security','G','IT','Data protection incidents.',9);

INSERT INTO public.kpis(code,name,pillar,unit,entry_level,framework_mapping,segment_id,guidance_what,guidance_where,guidance_example,min_value,max_value,aggregation) VALUES
('E01','Electricity consumed','E','kWh','branch','GRI 302-1, SLFRS S2 Scope 2',(SELECT id FROM segments WHERE name='Energy and emissions'),'Total electricity units used by the branch in the quarter (sum of the 3 monthly bills).','CEB or LECO bill, "Units consumed".','Kandy, Q4 2026, 14,460 kWh',0,1000000,'sum'),
('E02','Diesel for generators','E','litres','branch','GRI 305-1, SLFRS S2 Scope 1',(SELECT id FROM segments WHERE name='Energy and emissions'),'Litres of diesel bought for the standby generator in the quarter.','Fuel purchase invoices or generator log book.','Galle, Q4 2026, 320 litres',0,100000,'sum'),
('E03','Fleet fuel','E','litres','bank','GRI 305-1, Scope 1',(SELECT id FROM segments WHERE name='Energy and emissions'),'Total litres of fuel used by bank-owned vehicles in the quarter.','Fleet fuel card statement from Transport unit.','Q4 2026, 18,400 litres',0,1000000,'sum'),
('E06','Business air travel','E','passenger-km','bank','GRI 305-3, Scope 3',(SELECT id FROM segments WHERE name='Energy and emissions'),'Total passenger-km flown by staff on business trips.','Travel agent quarterly report.','Q4 2026, 210,000 passenger-km',0,10000000,'sum'),
('E04','Water consumed','E','m3','branch','GRI 303-5',(SELECT id FROM segments WHERE name='Resource use and waste'),'Cubic metres of water used in the quarter.','NWSDB water bill, "Consumption (m3)".','Negombo, Q4 2026, 210 m3',0,100000,'sum'),
('E05','Paper used','E','kg','branch','GRI 301-1, Scope 3',(SELECT id FROM segments WHERE name='Resource use and waste'),'Kilograms of paper issued to the branch (1 ream A4 ≈ 2.5 kg).','Stationery issue register.','Kurunegala, Q4 2026, 410 kg',0,100000,'sum'),
('E07','Waste recycled','E','kg','branch','GRI 306-4',(SELECT id FROM segments WHERE name='Resource use and waste'),'Kilograms of paper, plastic and e-waste sent for recycling.','Recycler collection receipts.','Galle, Q4 2026, 150 kg',0,100000,'sum'),
('E08','Green loans outstanding','E','LKR mn','bank','CBSL Annex I',(SELECT id FROM segments WHERE name='Green finance'),'Outstanding balance of eligible green loans at quarter end. Filled automatically from the green loan register.','Green loan register (this app).','Q4 2026, 3,735 LKR mn',0,NULL,'last'),
('E09','Green loans granted in quarter','E','LKR mn','bank','CBSL Annex I',(SELECT id FROM segments WHERE name='Green finance'),'Value of eligible green loans granted in the quarter. Filled automatically from the green loan register.','Green loan register (this app).','Q4 2026, 4,245 LKR mn',0,NULL,'sum'),
('G09','Corporate loans screened for E&S risk','G','%','bank','CBSL Direction 05/2022',(SELECT id FROM segments WHERE name='Green finance'),'Share of new corporate loans that went through environmental and social risk screening.','Credit risk unit E&S screening log.','Q4 2026, 82%',0,100,'avg'),
('S09','New SME and microfinance accounts','S','count','bank','SASB FN-CB-240a',(SELECT id FROM segments WHERE name='Financial inclusion'),'Number of new SME and microfinance loan or deposit accounts opened.','Core banking MIS report by product.','Q4 2026, 2,140',0,NULL,'sum'),
('S01','Total employees','S','count','bank','GRI 2-7',(SELECT id FROM segments WHERE name='People and diversity'),'Headcount of permanent and contract staff on the last day of the quarter.','HRIS headcount report.','Q4 2026, 4,820',0,NULL,'last'),
('S02','Female employees','S','%','bank','GRI 405-1',(SELECT id FROM segments WHERE name='People and diversity'),'Women as a percentage of total employees at quarter end.','HRIS gender report.','Q4 2026, 41.5%',0,100,'avg'),
('S03','Training hours per employee','S','hours','bank','GRI 404-1',(SELECT id FROM segments WHERE name='People and diversity'),'Total training hours in the quarter divided by headcount.','Learning management system report.','Q4 2026, 6.2 hours',0,200,'sum'),
('S04','New joiners','S','count','bank','GRI 401-1',(SELECT id FROM segments WHERE name='People and diversity'),'Number of employees who joined in the quarter.','HRIS joiners report.','Q4 2026, 96',0,NULL,'sum'),
('S05','Leavers','S','count','bank','GRI 401-1',(SELECT id FROM segments WHERE name='People and diversity'),'Number of employees who left in the quarter for any reason.','HRIS leavers report.','Q4 2026, 71',0,NULL,'sum'),
('S08','Average salary','S','LKR ''000','bank','GRI 405-2',(SELECT id FROM segments WHERE name='People and diversity'),'Average monthly gross salary in thousands of rupees.','Payroll summary.','Q4 2026, 168',0,NULL,'avg'),
('G03','Women in management','G','%','bank','GRI 405-1',(SELECT id FROM segments WHERE name='People and diversity'),'Women as a percentage of managers (AGM grade and above).','HRIS grade report.','Q4 2026, 29%',0,100,'avg'),
('S06','Workplace incidents','S','count','bank','GRI 403-9',(SELECT id FROM segments WHERE name='Health and safety'),'Number of recorded work-related injuries in the quarter.','Health and safety incident register.','Q4 2026, 2',0,NULL,'sum'),
('S07','Community investment','S','LKR mn','bank','GRI 201-1',(SELECT id FROM segments WHERE name='Community'),'Money spent on CSR and community projects in the quarter.','CSR budget ledger.','Q4 2026, 24.5 LKR mn',0,NULL,'sum'),
('G01','Board meetings held','G','count','bank','GRI 2-9',(SELECT id FROM segments WHERE name='Governance and ethics'),'Number of board meetings held in the quarter.','Company secretary minutes register.','Q4 2026, 4',0,50,'sum'),
('G02','Women on the board','G','%','bank','GRI 405-1',(SELECT id FROM segments WHERE name='Governance and ethics'),'Women directors as a percentage of the board at quarter end.','Board composition list.','Q4 2026, 22%',0,100,'avg'),
('G04','Ethics and anti-corruption training sessions','G','count','bank','GRI 205-2',(SELECT id FROM segments WHERE name='Governance and ethics'),'Number of ethics and anti-corruption training sessions run.','Compliance training log.','Q4 2026, 18',0,NULL,'sum'),
('G05','Internal audit findings','G','count','bank','voluntary',(SELECT id FROM segments WHERE name='Governance and ethics'),'Number of new internal audit findings raised in the quarter.','Internal audit tracker.','Q4 2026, 27',0,NULL,'sum'),
('G06','Confirmed incidents of corruption','G','count','bank','GRI 205-3',(SELECT id FROM segments WHERE name='Governance and ethics'),'Number of confirmed corruption cases in the quarter.','Compliance case register.','Q4 2026, 0',0,NULL,'sum'),
('G07','Data protection incidents','G','count','bank','GRI 418-1, PDPA',(SELECT id FROM segments WHERE name='Data privacy and security'),'Number of confirmed personal-data breaches or complaints under the PDPA.','IT security incident register.','Q4 2026, 1',0,NULL,'sum');

INSERT INTO public.emission_factors(key,name,unit,kgco2e_per_unit,scope,source,year) VALUES
('grid','Grid electricity, Sri Lanka','kWh',0.50,2,'placeholder',2026),('diesel','Diesel','litre',2.68,1,'indicative',2026),('petrol','Petrol','litre',2.31,1,'indicative',2026),('paper','Paper','kg',0.92,3,'indicative',2026),('air','Short-haul air travel','passenger-km',0.15,3,'indicative',2026);

INSERT INTO public.periods(label,start_date,end_date,due_date,status) VALUES ('Q3 2026','2026-07-01','2026-09-30','2026-10-15','closed'),('Q4 2026','2026-10-01','2026-12-31','2027-01-15','open');

INSERT INTO public.taxonomy_categories(name) VALUES ('Renewable energy'),('Energy efficiency'),('Green buildings'),('Clean transportation'),('Sustainable agriculture and forestry'),('Water and wastewater management'),('Pollution prevention and control'),('Climate change adaptation');

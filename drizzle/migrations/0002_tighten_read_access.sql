
CREATE OR REPLACE FUNCTION public.colleague_ids(_user_id uuid) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT a2.user_id FROM public.assignments a1 JOIN public.assignments a2 ON a2.segment_id = a1.segment_id WHERE a1.user_id = _user_id
$$;
CREATE OR REPLACE FUNCTION public.has_any_role(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id) $$;
REVOKE EXECUTE ON FUNCTION public.colleague_ids(uuid), public.has_any_role(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.colleague_ids(uuid), public.has_any_role(uuid) TO authenticated, service_role;

DROP POLICY "read runs" ON public.report_runs;
CREATE POLICY "read runs" ON public.report_runs FOR SELECT TO authenticated USING ((select public.is_lead((select auth.uid()))));

DROP POLICY "read assignments" ON public.assignments;
CREATE POLICY "read assignments" ON public.assignments FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR (select public.is_lead((select auth.uid()))));

DROP POLICY "read organisations" ON public.organisations;
CREATE POLICY "read organisations" ON public.organisations FOR SELECT TO authenticated USING ((select public.has_any_role((select auth.uid()))));

DROP POLICY "read audit" ON public.audit_log;
CREATE POLICY "read audit" ON public.audit_log FOR SELECT TO authenticated USING (
  (select public.is_lead((select auth.uid()))) OR user_id = (select auth.uid())
  OR EXISTS (SELECT 1 FROM public.data_points d WHERE d.id = audit_log.record_id)
  OR EXISTS (SELECT 1 FROM public.green_loans g WHERE g.id = audit_log.record_id));

DROP POLICY "read profiles" ON public.profiles;
CREATE POLICY "read profiles" ON public.profiles FOR SELECT TO authenticated USING (
  user_id = (select auth.uid()) OR (select public.is_lead((select auth.uid())))
  OR user_id IN (SELECT public.colleague_ids((select auth.uid()))));

DROP POLICY "evidence upload" ON storage.objects;
CREATE POLICY "evidence upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'evidence' AND owner_id = (select auth.uid()::text)
  AND (EXISTS (SELECT 1 FROM public.data_points d WHERE d.id::text = (storage.foldername(name))[1])
    OR EXISTS (SELECT 1 FROM public.green_loans g WHERE g.id::text = (storage.foldername(name))[1])));

DROP POLICY "evidence read" ON storage.objects;
CREATE POLICY "evidence read" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'evidence' AND (owner_id = (select auth.uid()::text)
    OR EXISTS (SELECT 1 FROM public.evidence_files f WHERE f.storage_path = storage.objects.name)));

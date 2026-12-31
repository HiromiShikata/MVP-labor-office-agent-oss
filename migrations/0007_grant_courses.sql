CREATE TABLE grant_courses(id TEXT PRIMARY KEY, course_name TEXT NOT NULL, source_url TEXT NOT NULL);
CREATE TABLE grant_course_requirements(course_id TEXT NOT NULL REFERENCES grant_courses(id), requirement_text TEXT NOT NULL, confirmable_by TEXT NOT NULL, PRIMARY KEY(course_id, requirement_text));
CREATE TABLE grant_candidates(id TEXT PRIMARY KEY, client_id TEXT NOT NULL REFERENCES clients(id), course_id TEXT NOT NULL REFERENCES grant_courses(id), confirmed_requirement_count INTEGER NOT NULL, unconfirmed_requirement_count INTEGER NOT NULL, basis_json TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(client_id, course_id));
INSERT INTO grant_courses(id,course_name,source_url) VALUES
 ('employment_adjustment','雇用調整助成金','https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyufukin/pageL07_20200515.html'),
 ('industrial_employment_stability','産業雇用安定助成金','https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyufukin/sankokinsangyourenkeijinzaikakuhotou_00001.html'),
 ('early_reemployment_support','早期再就職支援等助成金','https://www.mhlw.go.jp/stf/newpage_21924.html'),
 ('specific_jobseeker_employment','特定求職者雇用開発助成金','https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyufukin/tokutei_konnan.html'),
 ('trial_employment','トライアル雇用助成金','https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/newpage_16286.html'),
 ('regional_employment_development','地域雇用開発助成金','https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyufukin/chiiki.html'),
 ('human_resources_support','人材確保等支援助成金','https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/0000199292_00001.html'),
 ('year_round_employment','通年雇用助成金','https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/koyou_roudou/koyou/kyufukin/tsunen.html');
INSERT INTO grant_course_requirements(course_id,requirement_text,confirmable_by) VALUES
 ('employment_adjustment','雇用保険の適用事業所であること','employee_records'),
 ('employment_adjustment','事業活動の縮小により雇用維持が必要であること','consultation_facts'),
 ('industrial_employment_stability','雇用保険の適用事業所であること','employee_records'),
 ('industrial_employment_stability','在籍型出向を実施していること','consultation_facts'),
 ('early_reemployment_support','雇用保険の適用事業所であること','employee_records'),
 ('early_reemployment_support','離職者の再就職支援を実施していること','consultation_facts'),
 ('specific_jobseeker_employment','雇用保険の適用事業所であること','employee_records'),
 ('specific_jobseeker_employment','対象となる求職者を雇い入れていること','employee_records'),
 ('trial_employment','雇用保険の適用事業所であること','employee_records'),
 ('trial_employment','試行雇用を実施していること','consultation_facts'),
 ('regional_employment_development','雇用保険の適用事業所であること','employee_records'),
 ('regional_employment_development','指定地域に事業所を設置していること','client_records'),
 ('human_resources_support','雇用保険の適用事業所であること','employee_records'),
 ('human_resources_support','雇用管理制度を導入していること','consultation_facts'),
 ('year_round_employment','雇用保険の適用事業所であること','employee_records'),
 ('year_round_employment','季節労働者を通年雇用していること','employee_records');

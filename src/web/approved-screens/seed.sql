PRAGMA foreign_keys=ON;
INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES
('c01','あおば精機株式会社','千葉県','千葉市','製造業','12人','2027-01-01'),
('c02','あさひ建設株式会社','千葉県','船橋市','建設業','38人','2027-01-01'),
('c03','あすなろ福祉会','千葉県','柏市','医療・福祉','24人','2027-01-01'),
('c04','いちょう運輸株式会社','千葉県','市川市','運輸業','108人','2027-01-01'),
('c05','うみかぜ商事株式会社','千葉県','木更津市','卸売業・小売業','27人','2027-01-01'),
('c06','えびすサービス株式会社','千葉県','松戸市','サービス業','21人','2027-01-01'),
('c07','おおぞら情報株式会社','千葉県','千葉市','情報通信業','47人','2027-01-01'),
('c08','かえで食品工業株式会社','千葉県','茂原市','製造業','14人','2027-01-01'),
('c09','かしわ電設株式会社','千葉県','柏市','建設業','126人','2027-01-01'),
('c10','きさらぎ薬局株式会社','千葉県','市川市','卸売業・小売業','25人','2027-01-01'),
('c11','きぼう介護センター','千葉県','船橋市','医療・福祉','56人','2027-01-01'),
('c12','くろしお物流株式会社','千葉県','勝浦市','運輸業','15人','2027-01-01'),
('c13','けやき企画株式会社','千葉県','松戸市','サービス業','29人','2027-01-01'),
('c14','こもれび工房株式会社','千葉県','いすみ市','製造業','154人','2027-01-01'),
('c15','さくら総合病院','千葉県','千葉市','医療・福祉','23人','2027-01-01'),
('c16','しおさい水産株式会社','千葉県','銚子市','卸売業・小売業','68人','2027-01-01'),
('c17','すずらん印刷株式会社','千葉県','船橋市','製造業','17人','2027-01-01'),
('c18','せせらぎ設備株式会社','千葉県','市川市','建設業','182人','2027-01-01'),
('c19','そよかぜネット株式会社','千葉県','柏市','情報通信業','22人','2027-01-01'),
('c20','たんぽぽ商店株式会社','千葉県','木更津市','卸売業・小売業','26人','2027-01-01'),
('c21','ちば中央運輸株式会社','千葉県','千葉市','運輸業','82人','2027-01-01'),
('c22','つばさメディカル株式会社','千葉県','松戸市','医療・福祉','13人','2027-01-01'),
('c23','てらす人材サービス株式会社','千葉県','船橋市','サービス業','28人','2027-01-01'),
('c24','ときわ機械工業株式会社','千葉県','柏市','製造業','94人','2027-01-01'),
('c25','なぎさ建材株式会社','千葉県','市川市','卸売業・小売業','20人','2027-01-01'),
('c26','にじいろ保育株式会社','千葉県','千葉市','医療・福祉','216人','2027-01-01'),
('c27','のぞみソフトウェア株式会社','千葉県','船橋市','情報通信業','16人','2027-01-01'),
('c28','はるかぜ建設株式会社','千葉県','柏市','建設業','73人','2027-01-01'),
('c29','ひかり電子工業株式会社','千葉県','千葉市','製造業','24人','2027-01-01'),
('c30','ふたば食品株式会社','千葉県','木更津市','卸売業・小売業','18人','2027-01-01'),
('c31','ほしの物流株式会社','千葉県','いすみ市','運輸業','19人','2027-01-01'),
('c32','まつばサービス株式会社','千葉県','市川市','サービス業','16人','2027-01-01');
INSERT INTO employees(id,client_id,display_name,hired_on,left_on,employment_type,monthly_pay_yen,social_insurance,employment_insurance) VALUES
('e01','c01','佐倉 みのり','2027-01-13',NULL,'正社員',320000,1,1),('e02','c01','大森 直人','2022-10-03',NULL,'正社員',320000,1,1),('e03','c01','山岸 佳奈','2025-06-16',NULL,'パート',110000,0,1),('e04','c01','青山 亮介','2021-04-01',NULL,'正社員',340000,1,1),('e05','c01','星野 美咲','2023-11-01',NULL,'契約社員',280000,1,1),('e06','c01','水野 拓海','2026-02-02',NULL,'正社員',300000,1,1),('e07','c01','藤原 由紀','2020-07-15',NULL,'パート',100000,0,1),('e08','c01','桐谷 翔','2024-09-01',NULL,'正社員',320000,1,1),('e09','c01','三浦 千尋','2022-01-17',NULL,'契約社員',290000,1,1),('e10','c01','川原 大輔','2025-03-03',NULL,'正社員',310000,1,1),('e11','c01','朝倉 彩','2023-05-08',NULL,'パート',120000,0,1),('e12','c01','白井 悠真','2021-12-01',NULL,'正社員',315000,1,1),
('e13','c02','相原 直人','2024-03-01',NULL,'正社員',300000,1,1),('e14','c03','小野寺 佳奈','2023-04-01',NULL,'正社員',280000,1,1),('e15','c04','青山 亮介','2021-04-01',NULL,'正社員',330000,1,1),('e16','c05','星野 美咲','2023-11-01',NULL,'契約社員',260000,1,1),('e17','c06','水野 拓海','2026-02-02',NULL,'正社員',290000,1,1),('e18','c07','藤原 由紀','2020-07-15',NULL,'パート',120000,0,1),('e19','c08','桐谷 翔','2024-09-01',NULL,'正社員',310000,1,1),('e20','c09','従業員 09','2024-01-01',NULL,'正社員',300000,1,1),('e21','c10','従業員 10','2024-01-01',NULL,'正社員',300000,1,1),('e22','c11','従業員 11','2024-01-01',NULL,'正社員',300000,1,1),('e23','c12','従業員 12','2024-01-01',NULL,'正社員',300000,1,1),('e24','c13','従業員 13','2024-01-01',NULL,'正社員',300000,1,1),('e25','c14','従業員 14','2024-01-01',NULL,'正社員',300000,1,1),('e26','c15','従業員 15','2024-01-01',NULL,'正社員',300000,1,1),('e27','c16','従業員 16','2024-01-01',NULL,'正社員',300000,1,1),('e28','c17','従業員 17','2024-01-01',NULL,'正社員',300000,1,1),('e29','c18','従業員 18','2024-01-01',NULL,'正社員',300000,1,1),('e30','c19','従業員 19','2024-01-01',NULL,'正社員',300000,1,1),('e31','c20','従業員 20','2024-01-01',NULL,'正社員',300000,1,1),('e32','c21','従業員 21','2024-01-01',NULL,'正社員',300000,1,1),('e33','c22','従業員 22','2024-01-01',NULL,'正社員',300000,1,1),('e34','c23','従業員 23','2024-01-01',NULL,'正社員',300000,1,1),('e35','c24','従業員 24','2024-01-01',NULL,'正社員',300000,1,1),('e36','c25','従業員 25','2024-01-01',NULL,'正社員',300000,1,1),('e37','c26','従業員 26','2024-01-01',NULL,'正社員',300000,1,1),('e38','c27','従業員 27','2024-01-01',NULL,'正社員',300000,1,1),('e39','c28','従業員 28','2024-01-01',NULL,'正社員',300000,1,1),('e40','c29','従業員 29','2024-01-01',NULL,'正社員',300000,1,1),('e41','c30','従業員 30','2024-01-01',NULL,'正社員',300000,1,1),('e42','c31','従業員 31','2024-01-01',NULL,'正社員',300000,1,1),('e43','c32','従業員 32','2024-01-01',NULL,'正社員',300000,1,1);
INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES
('ev32','law','労働基準法 第32条','労働基準法 第32条','https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049','2027-01-01',NULL,NULL,'2027-01-01','使用者は、労働者に、休憩時間を除き一週間について四十時間を超えて、労働させてはならない。'),
('ev36','law','労働基準法 第36条','労働基準法 第36条','https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049','2027-01-01',NULL,NULL,'2027-01-01','時間外及び休日の労働に関する協定。'),
('ev39','law','労働基準法','第39条','https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049','2027-01-01',NULL,NULL,'2027-01-01','使用者は、雇入れの日から起算して六箇月間継続勤務し全労働日の八割以上出勤した労働者に対して有給休暇を与えなければならない。'),
('ev39p3','law','労働基準法','第39条第3項','https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049','2027-01-01',NULL,NULL,'2027-01-01','次に掲げる労働者（一週間の所定労働時間が厚生労働省令で定める時間以上の者を除く。）の有給休暇の日数については、前二項の規定にかかわらず、これらの規定による有給休暇の日数を基準とし、通常の労働者の一週間の所定労働日数として厚生労働省令で定める日数又は当該労働者の一週間の所定労働日数の区分に応じて定める。'),
('ev89','law','労働基準法 第89条','労働基準法 第89条','https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049','2027-01-01',NULL,NULL,'2027-01-01','常時十人以上の労働者を使用する使用者は、就業規則を作成しなければならない。'),
('eviku','law','育児・介護休業法 第5条','育児・介護休業法 第5条','https://laws.e-gov.go.jp/api/2/law_data/403AC0000000076','2027-01-01',NULL,NULL,'2027-01-01','労働者は、その養育する一歳に満たない子について育児休業をすることができる。'),
('evshaho24','law','健康保険法施行規則','第24条','https://laws.e-gov.go.jp/api/2/law_data/215M10000008036','2027-01-01',NULL,NULL,'2027-01-01','被保険者の資格の取得に関する届出は、事実があった日から五日以内に行う。'),
('evnenkin15','law','厚生年金保険法施行規則','第15条','https://laws.e-gov.go.jp/api/2/law_data/329M50000100037','2027-01-01',NULL,NULL,'2027-01-01','厚生年金保険被保険者資格取得届を機構に提出する。'),
('evkoyo6','law','雇用保険法施行規則 第6条','雇用保険法施行規則 第6条','https://laws.e-gov.go.jp/api/2/law_data/350M50002000003','2027-01-01',NULL,NULL,'2027-01-01','資格取得届を事業所の所在地を管轄する公共職業安定所に提出する。'),
('ev20a','law','労働基準法','第20条第1項','https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049','2027-01-01',NULL,NULL,'2027-01-01','使用者は、労働者を解雇しようとする場合においては、少くとも三十日前にその予告をしなければならない。三十日前に予告をしない使用者は、三十日分以上の平均賃金を支払わなければならない。'),
('ev20b','law','労働基準法','第20条第2項','https://laws.e-gov.go.jp/api/2/law_data/322AC0000000049','2027-01-01',NULL,NULL,'2027-01-01','前項の予告の日数は、一日について平均賃金を支払つた場合においては、その日数を短縮することができる。'),
('ev16','law','労働契約法','第16条','https://laws.e-gov.go.jp/api/2/law_data/419AC0000000128','2027-01-01',NULL,NULL,'2027-01-01','解雇は、客観的に合理的な理由を欠き、社会通念上相当であると認められない場合は、その権利を濫用したものとして、無効とする。'),
('ev243','law','労働基準法施行規則','第24条の3第3項','https://laws.e-gov.go.jp/api/2/law_data/322M40000100023','2027-01-01',NULL,NULL,'2027-01-01','使用者は、その雇入れの日から起算して六箇月間継続勤務し全労働日の八割以上出勤した労働者に対して、継続し、又は分割した十労働日の有給休暇を与えなければならない。週所定労働日数に応じた比例付与の定めがある。'),
('evpremium','guide','健康保険・厚生年金保険料額表','千葉県 令和8年度','https://www.kyoukaikenpo.or.jp/','2026',NULL,NULL,'2027-01-01','標準報酬月額320,000円、健康保険料率9.73%、介護保険料率1.62%、子ども・子育て支援金率0.23%、厚生年金保険料率18.3%。');
DELETE FROM evidence WHERE id NOT IN ('ev32','ev36','ev39','ev39p3','ev89','eviku','evshaho24','evnenkin15','evkoyo6','ev20a','ev20b','ev16','ev243','evpremium');
INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json,topic) VALUES
('consult-dismissal','c01','正社員の解雇に向けた対応','needs_review','2027-01-15T07:48:00.000Z','2027-01-15T07:48:00.000Z','review', '["forbidden_category"]','解雇'),
('consult-overtime','c06','残業代の計算方法','needs_review','2027-01-14T14:13:00.000Z','2027-01-14T14:13:00.000Z','review','["low_confidence"]','賃金'),
('consult-dismissal-pay','c08','解雇予告手当の算定','needs_review','2027-01-14T07:11:00.000Z','2027-01-14T07:11:00.000Z','review','["forbidden_category"]','解雇'),
('consult-fixed-overtime','c13','固定残業代の不足額','needs_review','2027-01-13T13:36:00.000Z','2027-01-13T13:36:00.000Z','review','["insufficient_evidence"]','賃金'),
('consult-guidance','c15','指導後も改善しない社員への対応','needs_review','2027-01-13T06:34:00.000Z','2027-01-13T06:34:00.000Z','review','["forbidden_category"]','解雇'),
('consult-overtime2','c20','深夜残業の割増率','needs_review','2027-01-12T12:59:00.000Z','2027-01-12T12:59:00.000Z','review','["low_confidence"]','賃金'),
('consult-dismissal2','c22','整理解雇の進め方','needs_review','2027-01-12T05:57:00.000Z','2027-01-12T05:57:00.000Z','review','["forbidden_category"]','解雇'),
('consult-holiday','c02','週3日勤務のパートの有給休暇','auto_answered','2027-01-12T05:00:00.000Z','2027-01-12T05:00:00.000Z','auto_answer', '[]','休暇'),
('consult-holiday2','c27','休日出勤の割増賃金','needs_review','2027-01-11T12:22:00.000Z','2027-01-11T12:22:00.000Z','review','["insufficient_evidence"]','賃金'),
('consult-absence','c29','無断欠勤が続く社員への対応','needs_review','2027-01-11T05:20:00.000Z','2027-01-11T05:20:00.000Z','review','["forbidden_category"]','解雇');
WITH RECURSIVE nums(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM nums WHERE n<22) INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json,topic) SELECT 'auto-'||printf('%02d',n),'c'||printf('%02d',((n-1)%32)+1),'有給休暇の取扱い '||n,'auto_answered','2027-01-10T03:00:00.000Z','2027-01-10T03:00:00.000Z','auto_answer','[]','休暇' FROM nums;
WITH RECURSIVE nums(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM nums WHERE n<31) INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json,topic) SELECT 'replied-'||printf('%02d',n),'c'||printf('%02d',((n-1)%32)+1),'相談への回答 '||n,'replied','2027-01-09T03:00:00.000Z','2027-01-09T03:00:00.000Z','answered','[]','一般' FROM nums;
INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json,topic) VALUES('consult-overtime-aoba','c01','月給者の残業単価','replied','2027-01-09T05:00:00.000Z','2027-01-09T05:00:00.000Z','answered','[]','賃金');
INSERT INTO consultation_messages(id,consultation_id,sender_role,body,created_at) VALUES
('msg-dismissal','consult-dismissal','client','勤務態度に問題がある正社員を来月末で解雇したいと考えています。いつまでに何をすればよいでしょうか。','2027-01-15T07:48:00.000Z'),
('msg-holiday','consult-holiday','client','週3日・1日6時間で働くパートが入社から6か月たちました。有給休暇は何日与えればよいでしょうか。','2027-01-12T05:00:00.000Z');
INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES
('ans-dismissal','consult-dismissal','解雇する場合は原則として少なくとも30日前に予告するか、30日分以上の平均賃金を支払う必要があります。[1]'||char(10)||char(10)||'予告手当を支払う日数に応じて予告期間を短縮できます。[2]'||char(10)||char(10)||'ただし、予告や手当の支払いだけで解雇が有効になるわけではありません。[3]'||char(10)||char(10)||'客観的に合理的な理由と社会通念上の相当性がなければ解雇は無効となります。[3]'||char(10)||char(10)||'勤務状況の記録、指導や改善の経緯を確認し、解雇を通知する前に社労士へご相談ください。[3]',0.78,'review',NULL,'2027-01-15T07:48:00.000Z'),
('ans-holiday','consult-holiday','入社から6か月継続勤務し、全労働日の8割以上出勤していれば、年次有給休暇の付与が必要です。[1]'||char(10)||char(10)||'週の所定労働時間が18時間で、週所定労働日数が3日の場合は比例付与の対象です。[2]'||char(10)||char(10)||'継続勤務6か月の付与日数は5日です。[3]'||char(10)||char(10)||'出勤率と契約上の所定労働日数を確認し、要件を満たしていれば付与してください。[1]',0.99,'auto_answer',NULL,'2027-01-12T05:00:00.000Z');
INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES
('run-dismissal','consult-dismissal','consultation','fixture','fixture','["ev20a","ev20b","ev16"]',0.78,'review','2027-01-15T07:48:00.000Z'),
('run-holiday','consult-holiday','consultation','fixture','fixture','["ev39","ev39","ev243"]',0.99,'auto_answer','2027-01-12T05:00:00.000Z');
INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES('proc-qual','c01','e01','social_insurance_acquisition','collecting_info','2027-01-13','2027-01-13T01:00:00.000Z'),('proc-admin','c01','e01','social_insurance_acquisition','drafted','2027-01-13','2027-01-13T01:00:00.000Z');
WITH RECURSIVE nums(n) AS (SELECT 2 UNION ALL SELECT n+1 FROM nums WHERE n<32) INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) SELECT 'proc-'||printf('%02d',n), 'c'||printf('%02d',((n-1)%32)+1), (SELECT id FROM employees WHERE client_id='c'||printf('%02d',((n-1)%32)+1) LIMIT 1), CASE WHEN n<=15 THEN 'social_insurance_acquisition' ELSE 'employment_insurance_acquisition' END, CASE WHEN n%3=0 THEN 'collecting_info' WHEN n%3=1 THEN 'drafted' ELSE 'submission_waiting' END, '2027-01-13', '2027-01-13T01:00:00.000Z' FROM nums;
INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) SELECT 'dl-'||id,id,'2027-01-18','evshaho24','open' FROM procedure_cases WHERE id<>'proc-qual';
INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) VALUES('deadline-qual','proc-qual','2027-01-18','evshaho24','open');
INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status,approved_by,approved_at,edited_by,edited_at) VALUES('draft-qual','proc-qual','shaho-acquisition-v1','{"name":"佐倉 みのり","birthDate":"1981-08-15","gender":"女性","acquiredOn":"2027-01-13","monthlyPayYen":320000,"employmentType":"正社員"}','{"errors":[]}','drafted',NULL,NULL,NULL,NULL);
INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status,approved_by,approved_at,edited_by,edited_at) VALUES('draft-admin','proc-admin','shaho-acquisition-v1','{"name":"佐倉 みのり","birthDate":"1981-08-15","gender":"女性","acquiredOn":"2027-01-13","monthlyPayYen":320000,"employmentType":"正社員"}','{"errors":[]}','drafted',NULL,NULL,NULL,NULL);
INSERT INTO procedure_questions(id,procedure_case_id,field_key,question,answer,created_at) VALUES('pq-qual-addr','proc-qual','address','住所を教えてください。',NULL,'2027-01-13'),('pq-qual-id','proc-qual','basicPensionNumber','基礎年金番号または個人番号を教えてください。',NULL,'2027-01-13'),('pq-qual-dependent','proc-qual','dependent','扶養の有無を教えてください。',NULL,'2027-01-13');
UPDATE grant_courses SET course_name=CASE id WHEN 'employment_adjustment' THEN 'キャリアアップ助成金（正社員化コース）' WHEN 'industrial_employment_stability' THEN '両立支援等助成金（育児休業等支援コース）' WHEN 'early_reemployment_support' THEN '人材開発支援助成金（人材育成支援コース）' WHEN 'specific_jobseeker_employment' THEN '65歳超雇用推進助成金（65歳超継続雇用促進コース）' WHEN 'trial_employment' THEN '人材確保等支援助成金（テレワークコース）' WHEN 'regional_employment_development' THEN 'トライアル雇用助成金（一般トライアルコース）' WHEN 'human_resources_support' THEN '両立支援等助成金（介護離職防止支援コース）' WHEN 'year_round_employment' THEN '人材開発支援助成金（事業展開等リスキリング支援コース）' END;
INSERT INTO grant_candidates(id,client_id,course_id,confirmed_requirement_count,unconfirmed_requirement_count,basis_json,created_at) VALUES
('grant01','c01','employment_adjustment',1,3,'[]','2027-01-15'),('grant02','c02','industrial_employment_stability',0,4,'[]','2027-01-15'),('grant03','c03','early_reemployment_support',1,2,'[]','2027-01-15'),('grant04','c04','specific_jobseeker_employment',0,4,'[]','2027-01-15'),('grant05','c05','trial_employment',1,2,'[]','2027-01-15'),('grant06','c06','regional_employment_development',0,5,'[]','2027-01-15'),('grant07','c07','human_resources_support',1,2,'[]','2027-01-15'),('grant08','c08','year_round_employment',0,4,'[]','2027-01-15');

INSERT INTO work_rules(id,client_id,version,effective_on,source_name,extracted_text) VALUES('rule-c01','c01','1.0','2026-04-01','就業規則','休暇、労働時間、服務規律について定める。');
INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES('proc-client-jan23','c01','e02','social_insurance_acquisition','drafted','2027-01-18','2027-01-18T01:00:00.000Z'),('proc-client-feb10','c01','e03','employment_insurance_acquisition','submission_waiting','2027-02-05','2027-02-05T01:00:00.000Z');
INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) VALUES('dl-client-jan23','proc-client-jan23','2027-01-23','evshaho24','open'),('dl-client-feb10','proc-client-feb10','2027-02-10','evkoyo6','open');

UPDATE deadlines SET due_on='2027-01-19' WHERE procedure_case_id='proc-02';
UPDATE deadlines SET due_on='2027-01-18' WHERE procedure_case_id IN ('proc-03','proc-admin');
UPDATE procedure_cases SET created_at='2027-01-12T01:00:00.000Z' WHERE id='proc-admin';

DELETE FROM deadlines WHERE procedure_case_id IN ('proc-14','proc-15','proc-30','proc-31','proc-32');
DELETE FROM procedure_cases WHERE id IN ('proc-14','proc-15','proc-30','proc-31','proc-32');

UPDATE deadlines SET due_on=CASE procedure_case_id
 WHEN 'proc-admin' THEN '2027-01-18' WHEN 'proc-qual' THEN '2027-01-18' WHEN 'proc-02' THEN '2027-01-18' WHEN 'proc-03' THEN '2027-01-19' WHEN 'proc-04' THEN '2027-01-19' WHEN 'proc-05' THEN '2027-01-20' WHEN 'proc-06' THEN '2027-01-20'
 WHEN 'proc-07' THEN '2027-01-21' WHEN 'proc-08' THEN '2027-01-21' WHEN 'proc-09' THEN '2027-01-22' WHEN 'proc-10' THEN '2027-01-22' WHEN 'proc-11' THEN '2027-01-23' WHEN 'proc-12' THEN '2027-01-23' WHEN 'proc-13' THEN '2027-01-23' WHEN 'proc-client-jan23' THEN '2027-01-23' ELSE '2027-02-10' END;
UPDATE procedure_cases SET status='submission_waiting' WHERE id IN ('proc-03','proc-17');
UPDATE procedure_cases SET status='drafted' WHERE id='proc-admin';
UPDATE procedure_cases SET status='collecting_info' WHERE id='proc-client-feb10';
UPDATE grant_candidates SET basis_json=CASE client_id
 WHEN 'c01' THEN '["有期雇用の従業員あり"]' WHEN 'c02' THEN '["育児休業の相談あり"]' WHEN 'c03' THEN '["従業員の研修を計画"]' WHEN 'c04' THEN '["定年後の継続雇用を検討"]' WHEN 'c05' THEN '["テレワーク制度の導入を検討"]' WHEN 'c06' THEN '["新規採用を予定"]' WHEN 'c07' THEN '["介護休業の相談あり"]' WHEN 'c08' THEN '["新事業に向けた研修を計画"]' END,
 unconfirmed_requirement_count=CASE client_id WHEN 'c05' THEN 3 WHEN 'c07' THEN 3 ELSE unconfirmed_requirement_count END;
UPDATE application_drafts SET payload_json='{"displayName":"佐倉 みのり","ageYears":45,"hiredOn":"2027-01-13","prefecture":"千葉県","monthlyPayYen":320000}' WHERE id='draft-admin';
UPDATE procedure_questions SET answer='2027年1月13日です。' WHERE id='pq-qual-addr';
INSERT INTO procedure_questions(id,procedure_case_id,field_key,question,answer,created_at) VALUES('pq-admin-hire','proc-admin','hiredOn','入社日を教えてください。','2027年1月13日です。','2027-01-13');

INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES
('run-overtime','consult-overtime','consultation','fixture','fixture','["ev36"]',0.81,'review','2027-01-14T14:13:00.000Z'),
('run-dismissal-pay','consult-dismissal-pay','consultation','fixture','fixture','["ev20a","ev20b"]',0.85,'review','2027-01-14T07:11:00.000Z'),
('run-fixed','consult-fixed-overtime','consultation','fixture','fixture','["ev36"]',0.76,'review','2027-01-13T13:36:00.000Z'),
('run-guidance','consult-guidance','consultation','fixture','fixture','["ev16"]',0.69,'review','2027-01-13T06:34:00.000Z'),
('run-overtime2','consult-overtime2','consultation','fixture','fixture','["ev36"]',0.89,'review','2027-01-12T12:59:00.000Z'),
('run-dismissal2','consult-dismissal2','consultation','fixture','fixture','["ev16"]',0.88,'review','2027-01-12T05:57:00.000Z'),
('run-holiday2','consult-holiday2','consultation','fixture','fixture','["ev36"]',0.67,'review','2027-01-11T12:22:00.000Z'),
('run-absence','consult-absence','consultation','fixture','fixture','["ev16"]',0.73,'review','2027-01-11T05:20:00.000Z');

DELETE FROM consultations WHERE id='replied-01';
DELETE FROM deadlines WHERE procedure_case_id='proc-client-jan23';
DELETE FROM procedure_cases WHERE id='proc-client-jan23';
INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES('proc-extra','c32','e43','employment_insurance_acquisition','collecting_info','2027-01-13','2027-02-06T01:00:00.000Z');
INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) VALUES('dl-extra','proc-extra','2027-02-10','evkoyo6','open');
UPDATE agent_runs SET evidence_ids_json='["ev39","ev39p3","ev243"]' WHERE id='run-holiday';
DELETE FROM deadlines WHERE procedure_case_id='proc-client-feb10';
DELETE FROM procedure_cases WHERE id='proc-client-feb10';
UPDATE procedure_cases SET client_id='c03',employee_id='e14',status='collecting_info' WHERE id='proc-02';
UPDATE procedure_cases SET client_id='c05',employee_id='e16',status='submission_waiting' WHERE id='proc-03';
UPDATE procedure_cases SET client_id='c07',employee_id='e18',status='drafted' WHERE id='proc-04';
UPDATE procedure_cases SET client_id='c09',employee_id='e20',status='collecting_info' WHERE id='proc-05';
UPDATE procedure_cases SET client_id='c11',employee_id='e22',status='submission_waiting' WHERE id='proc-06';
UPDATE procedure_cases SET client_id='c13',employee_id='e24',status='drafted' WHERE id='proc-07';
UPDATE procedure_cases SET client_id='c15',employee_id='e26',status='collecting_info' WHERE id='proc-08';
UPDATE procedure_cases SET client_id='c17',employee_id='e28',status='submission_waiting' WHERE id='proc-09';
UPDATE procedure_cases SET client_id='c19',employee_id='e30',status='drafted' WHERE id='proc-10';
UPDATE procedure_cases SET client_id='c21',employee_id='e32',status='collecting_info' WHERE id='proc-11';
UPDATE procedure_cases SET client_id='c23',employee_id='e34',status='submission_waiting' WHERE id='proc-12';
UPDATE procedure_cases SET client_id='c25',employee_id='e36',status='drafted' WHERE id='proc-13';
UPDATE employees SET display_name='三浦 千尋' WHERE id='e20';
UPDATE employees SET display_name='朝倉 彩' WHERE id='e22';
UPDATE employees SET display_name='雨宮 美月' WHERE id='e24';
UPDATE employees SET display_name='大槻 結衣' WHERE id='e26';
UPDATE employees SET display_name='神谷 由香' WHERE id='e28';
UPDATE employees SET display_name='長谷川 明' WHERE id='e30';
UPDATE employees SET display_name='石井 大樹' WHERE id='e32';
UPDATE employees SET display_name='山本 慎吾' WHERE id='e34';
UPDATE employees SET display_name='橋本 悠斗' WHERE id='e36';
UPDATE employees SET display_name='岡田 亮' WHERE id='e38';
UPDATE procedure_cases SET client_id='c01',employee_id='e03',kind='employment_insurance_acquisition',status='collecting_info' WHERE id='proc-extra';
INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES('proc-aoba-health','c27','e38','social_insurance_acquisition','collecting_info','2027-01-13','2027-01-01T14:00:00.000Z');
INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) VALUES('dl-aoba-health','proc-aoba-health','2027-01-23','evshaho24','open');
UPDATE deadlines SET due_on=CASE procedure_case_id WHEN 'proc-admin' THEN '2027-01-18' WHEN 'proc-02' THEN '2027-01-18' WHEN 'proc-03' THEN '2027-01-18' WHEN 'proc-04' THEN '2027-01-19' WHEN 'proc-05' THEN '2027-01-19' WHEN 'proc-06' THEN '2027-01-20' WHEN 'proc-07' THEN '2027-01-20' WHEN 'proc-08' THEN '2027-01-20' WHEN 'proc-09' THEN '2027-01-21' WHEN 'proc-10' THEN '2027-01-21' WHEN 'proc-11' THEN '2027-01-22' WHEN 'proc-12' THEN '2027-01-22' WHEN 'proc-13' THEN '2027-01-22' WHEN 'proc-aoba-health' THEN '2027-01-23' WHEN 'proc-qual' THEN '2027-01-23' ELSE '2027-02-10' END;
UPDATE procedure_cases SET created_at='2027-01-01T00:00:00.000Z' WHERE id='proc-admin';
UPDATE procedure_cases SET created_at='2027-01-01T01:00:00.000Z' WHERE id='proc-02';
UPDATE procedure_cases SET created_at='2027-01-01T02:00:00.000Z' WHERE id='proc-03';
UPDATE procedure_cases SET created_at='2027-01-01T03:00:00.000Z' WHERE id='proc-04';
UPDATE procedure_cases SET created_at='2027-01-01T04:00:00.000Z' WHERE id='proc-05';
UPDATE procedure_cases SET created_at='2027-01-01T05:00:00.000Z' WHERE id='proc-06';
UPDATE procedure_cases SET created_at='2027-01-01T06:00:00.000Z' WHERE id='proc-07';
UPDATE procedure_cases SET created_at='2027-01-01T07:00:00.000Z' WHERE id='proc-08';
UPDATE procedure_cases SET created_at='2027-01-01T08:00:00.000Z' WHERE id='proc-09';
UPDATE procedure_cases SET created_at='2027-01-01T09:00:00.000Z' WHERE id='proc-10';
UPDATE procedure_cases SET created_at='2027-01-01T10:00:00.000Z' WHERE id='proc-11';
UPDATE procedure_cases SET created_at='2027-01-01T11:00:00.000Z' WHERE id='proc-12';
UPDATE procedure_cases SET created_at='2027-01-01T12:00:00.000Z' WHERE id='proc-13';
UPDATE procedure_cases SET created_at='2027-01-01T13:00:00.000Z' WHERE id='proc-qual';
UPDATE procedure_cases SET client_id='c02',employee_id='e13',status='submission_waiting' WHERE id='proc-16';
UPDATE procedure_cases SET client_id='c04',employee_id='e15',status='drafted' WHERE id='proc-17';
UPDATE procedure_cases SET client_id='c06',employee_id='e17',status='collecting_info' WHERE id='proc-18';
UPDATE procedure_cases SET client_id='c08',employee_id='e19',status='submission_waiting' WHERE id='proc-19';
UPDATE procedure_cases SET client_id='c10',employee_id='e21',status='drafted' WHERE id='proc-20';
UPDATE procedure_cases SET client_id='c12',employee_id='e23',status='collecting_info' WHERE id='proc-21';
UPDATE procedure_cases SET client_id='c14',employee_id='e25',status='submission_waiting' WHERE id='proc-22';
UPDATE procedure_cases SET client_id='c16',employee_id='e27',status='drafted' WHERE id='proc-23';
UPDATE procedure_cases SET client_id='c18',employee_id='e29',status='collecting_info' WHERE id='proc-24';
UPDATE procedure_cases SET client_id='c20',employee_id='e31',status='submission_waiting' WHERE id='proc-25';
UPDATE procedure_cases SET client_id='c22',employee_id='e33',status='drafted' WHERE id='proc-26';
UPDATE procedure_cases SET client_id='c24',employee_id='e35',status='collecting_info' WHERE id='proc-27';
UPDATE procedure_cases SET client_id='c26',employee_id='e37',status='submission_waiting' WHERE id='proc-28';
UPDATE procedure_cases SET client_id='c28',employee_id='e39',status='drafted' WHERE id='proc-29';
UPDATE employees SET display_name='川原 大輔' WHERE id='e21';
UPDATE employees SET display_name='白井 悠真' WHERE id='e23';
UPDATE employees SET display_name='森川 健' WHERE id='e25';
UPDATE employees SET display_name='滝沢 陸' WHERE id='e27';
UPDATE employees SET display_name='岩田 翔太' WHERE id='e29';
UPDATE employees SET display_name='松本 玲奈' WHERE id='e31';
UPDATE employees SET display_name='中村 里奈' WHERE id='e33';
UPDATE employees SET display_name='池田 真由' WHERE id='e35';
UPDATE employees SET display_name='前田 沙織' WHERE id='e37';
UPDATE employees SET display_name='藤田 佳代' WHERE id='e39';
UPDATE consultations SET subject='有給休暇の取扱い１' WHERE id='auto-01';
UPDATE employees SET rowid=1200 WHERE id='e01';
UPDATE employees SET rowid=1100 WHERE id='e02';
UPDATE employees SET rowid=1000 WHERE id='e03';
UPDATE employees SET rowid=900 WHERE id='e04';
UPDATE employees SET rowid=800 WHERE id='e05';
UPDATE employees SET rowid=700 WHERE id='e06';
UPDATE employees SET rowid=600 WHERE id='e07';
UPDATE employees SET rowid=500 WHERE id='e08';
UPDATE employees SET rowid=400 WHERE id='e09';
UPDATE employees SET rowid=300 WHERE id='e10';
UPDATE employees SET rowid=200 WHERE id='e11';
UPDATE employees SET rowid=100 WHERE id='e12';
UPDATE evidence SET title='雇用保険法施行規則',locator='第6条' WHERE id='evkoyo6';
UPDATE evidence SET body='使用者は、労働者を解雇しようとする場合においては、少くとも三十日前にその予告をしなければならない。三十日前に予告をしない使用者は、三十日分以上の平均賃金を支払わなければならない。ただし、天災事変その他やむを得ない事由のために事業の継続が不可能となった場合又は労働者の責に帰すべき事由に基いて解雇する場合においては、この限りでない。' WHERE id='ev20a';
UPDATE evidence SET body='前項の予告の日数は、一日について平均賃金を支払った場合においては、その日数を短縮することができる。' WHERE id='ev20b';
UPDATE evidence SET body='解雇は、客観的に合理的な理由を欠き、社会通念上相当であると認められない場合は、その権利を濫用したものとして、無効とする。' WHERE id='ev16';

UPDATE evidence SET body='使用者は、当該事業場に、労働者の過半数で組織する労働組合がある場合においてはその労働組合、労働者の過半数で組織する労働組合がない場合においては労働者の過半数を代表する者との書面による協定をし、厚生労働省令で定めるところによりこれを行政官庁に届け出た場合においては、第三十二条から第三十二条の五まで若しくは第四十条の労働時間（以下この条において「労働時間」という。）又は前条の休日（以下この条において「休日」という。）に関する規定にかかわらず、その協定で定めるところによって労働時間を延長し、又は休日に労働させることができる。' WHERE id='ev36';
UPDATE evidence SET body='使用者は、その雇入れの日から起算して六箇月間継続勤務し全労働日の八割以上出勤した労働者に対して、継続し、又は分割した十労働日の有給休暇を与えなければならない。' WHERE id='ev39';
UPDATE evidence SET body='次に掲げる労働者（一週間の所定労働時間が厚生労働省令で定める時間以上の者を除く。）の有給休暇の日数については、前二項の規定にかかわらず、これらの規定による有給休暇の日数を基準とし、通常の労働者の一週間の所定労働日数として厚生労働省令で定める日数（第一号において「通常の労働者の週所定労働日数」という。）と当該労働者の一週間の所定労働日数又は一週間当たりの平均所定労働日数との比率を考慮して厚生労働省令で定める日数とする。' WHERE id='ev39p3';
UPDATE evidence SET body='常時十人以上の労働者を使用する使用者は、次に掲げる事項について就業規則を作成し、行政官庁に届け出なければならない。' WHERE id='ev89';
UPDATE evidence SET body='労働者は、その養育する一歳に満たない子について、その事業主に申し出ることにより、育児休業（第九条の二第一項に規定する出生時育児休業を除く。以下この条から第九条までにおいて同じ。）をすることができる。' WHERE id='eviku';
UPDATE evidence SET body='法第四十八条の規定による被保険者（任意継続被保険者を除く。以下この条、第二十九条、第三十五条の二から第三十六条の二まで及び第四十二条において同じ。）の資格の取得に関する届出は、当該事実があった日から五日以内に、次に掲げる事項を記載した様式第三号又は様式第三号の二による健康保険被保険者資格取得届を機構又は健康保険組合（第十一号において「保険者等」という。）（様式第三号の二によるものである場合にあっては、機構）に提出することによって行うものとする。' WHERE id='evshaho24';
UPDATE evidence SET body='法第二十七条の規定による当然被保険者（船員被保険者を除く。）の資格の取得の届出は、当該事実があつた日から五日以内に、厚生年金保険被保険者資格取得届・七十歳以上被用者該当届（様式第七号又は様式第七号の二（被保険者が同時に協会が管掌する健康保険の被保険者の資格を取得しないときは様式第七号に限る。）又は当該届書に記載すべき事項を記録した光ディスク（これに準ずる方法により一定の事項を確実に記録しておくことができる物を含む。以下同じ。）を機構に提出することによって行うものとする。' WHERE id='evnenkin15';
UPDATE evidence SET body='法第三十九条第三項の通常の労働者の一週間の所定労働日数として厚生労働省令で定める日数と当該労働者の一週間の所定労働日数又は一週間当たりの平均所定労働日数との比率を考慮して厚生労働省令で定める日数は、同項第一号に掲げる労働者にあつては次の表の上欄の週所定労働日数の区分に応じ、同項第二号に掲げる労働者にあつては同表の中欄の一年間の所定労働日数の区分に応じて、それぞれ同表の下欄に雇入れの日から起算した継続勤務期間の区分ごとに定める日数とする。' WHERE id='ev243';
DELETE FROM evidence WHERE id='evpremium';
INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES('evmhlw','guidance','厚生労働省 労働基準法 Q&A','','https://www.mhlw.go.jp/','current',NULL,NULL,'2027-01-01','');
UPDATE evidence SET fetched_at='2027-01-01T00:00:01Z' WHERE id='ev32';
UPDATE evidence SET fetched_at='2027-01-01T00:00:02Z' WHERE id='ev36';
UPDATE evidence SET fetched_at='2027-01-01T00:00:03Z' WHERE id='ev39';
UPDATE evidence SET fetched_at='2027-01-01T00:00:04Z' WHERE id='ev89';
UPDATE evidence SET fetched_at='2027-01-01T00:00:05Z' WHERE id='eviku';
UPDATE evidence SET fetched_at='2027-01-01T00:00:06Z' WHERE id='evshaho24';
UPDATE evidence SET fetched_at='2027-01-01T00:00:07Z' WHERE id='evnenkin15';
UPDATE evidence SET fetched_at='2027-01-01T00:00:08Z' WHERE id='evkoyo6';
UPDATE evidence SET fetched_at='2027-01-01T00:00:09Z' WHERE id='ev20a';
UPDATE evidence SET fetched_at='2027-01-01T00:00:10Z' WHERE id='ev39p3';
UPDATE evidence SET fetched_at='2027-01-01T00:00:11Z' WHERE id='ev16';
UPDATE evidence SET fetched_at='2027-01-01T00:00:12Z' WHERE id='ev243';
UPDATE evidence SET fetched_at='2027-01-01T00:00:13Z' WHERE id='ev20b';

INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES
('ans-list-overtime','consult-overtime','確認が必要なため、勤務記録と賃金台帳を確認してください。',0.81,'review',NULL,'2027-01-14T14:13:00.000Z'),
('ans-list-dismissal-pay','consult-dismissal-pay','確認が必要なため、解雇予告と平均賃金の資料を確認してください。',0.85,'review',NULL,'2027-01-14T07:11:00.000Z'),
('ans-list-fixed-overtime','consult-fixed-overtime','確認が必要なため、固定残業代の契約と支給実績を確認してください。',0.76,'review',NULL,'2027-01-13T13:36:00.000Z'),
('ans-list-guidance','consult-guidance','確認が必要なため、指導内容と改善状況を確認してください。',0.69,'review',NULL,'2027-01-13T06:34:00.000Z'),
('ans-list-overtime2','consult-overtime2','確認が必要なため、深夜勤務の記録と賃金台帳を確認してください。',0.89,'review',NULL,'2027-01-12T12:59:00.000Z'),
('ans-list-dismissal2','consult-dismissal2','確認が必要なため、整理解雇の理由と手続きの資料を確認してください。',0.88,'review',NULL,'2027-01-12T05:57:00.000Z'),
('ans-list-holiday2','consult-holiday2','確認が必要なため、勤務日数と休日労働の記録を確認してください。',0.67,'review',NULL,'2027-01-11T12:22:00.000Z'),
('ans-list-absence','consult-absence','確認が必要なため、欠勤の記録と連絡経緯を確認してください。',0.73,'review',NULL,'2027-01-11T05:20:00.000Z');
UPDATE consultations SET subject='週3日勤務のパートの有給休暇' WHERE id='auto-02';
INSERT INTO consultation_messages(id,consultation_id,sender_role,body,created_at) VALUES('msg-portal-approved','auto-02','client','週3日・1日6時間で働くパートが入社から6か月たちました。有給休暇は何日与えればよいでしょうか。','2027-01-12T05:00:00.000Z');
INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES('ans-portal-approved','auto-02','入社から6か月継続勤務し、全労働日の8割以上出勤していれば、年次有給休暇の付与が必要です。[1]'||char(10)||char(10)||'週の所定労働時間が18時間で、週所定労働日数が3日の場合は比例付与の対象です。[2]'||char(10)||char(10)||'継続勤務6か月の付与日数は5日です。[3]'||char(10)||char(10)||'出勤率と契約上の所定労働日数を確認し、要件を満たしていれば付与してください。[1]',0.99,'auto_answer','社労士','2027-01-12T05:00:00.000Z');
INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES('run-portal-approved','auto-02','consultation','fixture','fixture','["ev39","ev39p3","ev243"]',0.99,'auto_answer','2027-01-12T05:00:00.000Z');
UPDATE consultations SET subject='入社時の資格取得届',created_at='2027-01-11T04:00:00.000Z' WHERE id='auto-01';

UPDATE procedure_cases SET created_at='2027-01-01T13:00:00.000Z' WHERE id='proc-aoba-health';
UPDATE procedure_cases SET created_at='2027-01-01T14:00:00.000Z',employee_id='e02',status='submission_waiting' WHERE id='proc-qual';
UPDATE application_drafts SET status='approved',approved_by='社労士',approved_at='2027-01-14T03:00:00.000Z' WHERE procedure_case_id='proc-qual';
UPDATE evidence SET title='労働基準法',locator='第32条' WHERE id='ev32';
UPDATE evidence SET title='労働基準法',locator='第36条' WHERE id='ev36';
UPDATE evidence SET title='労働基準法',locator='第39条' WHERE id='ev39';
UPDATE evidence SET title='労働基準法',locator='第89条' WHERE id='ev89';
UPDATE evidence SET title='育児・介護休業法',locator='第5条' WHERE id='eviku';
UPDATE evidence SET title='労働基準法',locator='第20条第1項' WHERE id='ev20a';
UPDATE evidence SET title='労働基準法',locator='第39条第3項' WHERE id='ev39p3';
UPDATE evidence SET title='労働契約法',locator='第16条' WHERE id='ev16';
UPDATE evidence SET title='労働基準法施行規則',locator='第24条の3第3項' WHERE id='ev243';
UPDATE evidence SET title='労働基準法',locator='第20条第2項' WHERE id='ev20b';
UPDATE answers SET created_at='2027-01-15T03:00:00.000Z' WHERE id='ans-portal-approved';
UPDATE consultations SET updated_at='2027-01-15T03:00:00.000Z' WHERE id='auto-02';
UPDATE evidence SET body='事業主は、法第七条の規定により、その雇用する労働者が当該事業主の行う適用事業に係る被保険者となつたことについて、当該事実のあつた日の属する月の翌月十日までに、雇用保険被保険者資格取得届（当該被保険者の氏名、個人番号（行政手続における特定の個人を識別するための番号の利用等に関する法律（平成二十五年法律第二十七号）第二条第五項に規定する個人番号をいう。以下同じ。）、性別、生年月日、一週間の所定労働時間、被保険者番号（直近に交付された第十条第一項の雇用保険被保険者証（同項を除き、以下「被保険者証」という。）に記載されている被保険者番号をいう。以下同じ。）（過去に被保険者となつたことがある者に限る。）その他の職業安定局長が定める事項を記載した届書をいう。以下「資格取得届」という。）をその事業所の所在地を管轄する公共職業安定所の長に提出しなければならない。' WHERE id='evkoyo6';

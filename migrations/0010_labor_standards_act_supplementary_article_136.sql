INSERT INTO evidence (id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body)
SELECT '322AC0000000049-S136-1',kind,title,'附則第136条',source_url,source_version,effective_from,effective_to,fetched_at,'使用者は、第三十九条第一項から第四項までの規定による有給休暇を取得した労働者に対して、賃金の減額その他不利益な取扱いをしないようにしなければならない。'
FROM evidence WHERE id='322AC0000000049-1-1';

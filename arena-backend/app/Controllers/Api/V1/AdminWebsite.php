<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class AdminWebsite extends ResourceController
{
    protected $format='json';
    private function actor(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid; if($role!=='staff') return 0;
        $db=db_connect(); $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','website_management')->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }
    public function contentBlocks()
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        return $this->respond(['blocks'=>db_connect()->table('content_blocks')->orderBy('sort_order')->orderBy('block_key')->get()->getResultArray()]);
    }

    public function updateContentBlock($key)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Website management permission required.');
        $key=trim((string)$key);
        if(!preg_match('/^[a-zA-Z0-9._-]{2,100}$/',$key)) return $this->failValidationErrors('Invalid content block key.');
        $d=$this->request->getJSON(true)??[];
        $image=trim((string)($d['image_url']??$d['imageUrl']??''));
        $link=trim((string)($d['link_url']??$d['linkUrl']??''));
        foreach(['image'=>$image,'link'=>$link] as $label=>$url) if($url!=='' && (!filter_var($url,FILTER_VALIDATE_URL)||!str_starts_with($url,'https://'))) return $this->failValidationErrors(ucfirst($label).' URL must use HTTPS.');
        $row=[
            'block_key'=>$key,'title'=>substr(trim((string)($d['title']??'')),0,255),
            'subtitle'=>substr((string)($d['subtitle']??''),0,10000),
            'image_url'=>$image?:null,'link_url'=>$link?:null,
            'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):(!empty($d['isActive'])?1:0),
            'sort_order'=>(int)($d['sort_order']??$d['sortOrder']??0),'updated_by'=>$actor,
        ];
        $db=db_connect(); $exists=$db->table('content_blocks')->where('block_key',$key)->countAllResults()>0;
        if($exists) $db->table('content_blocks')->where('block_key',$key)->update($row); else $db->table('content_blocks')->insert($row);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'website.content_block.update','entity_type'=>'content_block','entity_id'=>0,'metadata'=>json_encode(['block_key'=>$key])]);
        return $this->respond(['success'=>true,'block_key'=>$key]);
    }

    public function platformTerms()
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $rows=db_connect()->table('platform_terms')->orderBy('version','DESC')->get()->getResultArray();
        foreach($rows as &$row) $row['content']=$row['terms_text'];
        return $this->respond(['terms'=>$rows]);
    }

    public function publishPlatformTerms()
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Website management permission required.');
        $content=trim((string)(($this->request->getJSON(true)??[])['content']??''));
        if(strlen($content)<100 || strlen($content)>100000) return $this->failValidationErrors('Platform terms must be 100-100000 characters.');
        $db=db_connect(); $db->transBegin();
        try {
            $latest=$db->query('SELECT version FROM platform_terms ORDER BY version DESC LIMIT 1 FOR UPDATE')->getRowArray();
            $version=(int)($latest['version']??0)+1;
            $db->table('platform_terms')->where('is_active',1)->update(['is_active'=>0]);
            $db->table('platform_terms')->insert(['version'=>$version,'terms_text'=>$content,'is_active'=>1,'created_by_user_id'=>$actor]);
            $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'website.platform_terms.publish','entity_type'=>'platform_terms','entity_id'=>$version]);
            if($db->transStatus()===false) throw new \RuntimeException('Platform terms publish transaction failed.');
            $db->transCommit(); return $this->respond(['success'=>true,'version'=>$version]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Platform terms publish failed: '.$e->getMessage());
            return $this->failServerError('Could not publish platform terms.');
        }
    }

    public function settings()
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $db=db_connect();
        return $this->respond([
            'site'=>$db->table('site_settings')->where('id',1)->get()->getRowArray(),
            'contact'=>$db->table('contact_info')->where('id',1)->get()->getRowArray(),
            'social_links'=>$db->table('social_links')->orderBy('sort_order')->get()->getResultArray(),
            'social_accounts'=>$db->table('social_media_accounts')->orderBy('sort_order')->get()->getResultArray(),
            'faqs'=>$db->table('faq_items')->orderBy('sort_order')->get()->getResultArray(),
            'versions'=>$db->table('app_versions')->orderBy('version_code','DESC')->get()->getResultArray(),
            'trust_badges'=>$db->table('trust_badges')->orderBy('sort_order')->get()->getResultArray(),
            'stat_tiles'=>$db->table('stat_tiles')->orderBy('sort_order')->get()->getResultArray(),
            'games'=>$db->table('games')->orderBy('sort_order')->get()->getResultArray(),
            'tournament_categories'=>$db->table('tournament_categories')->orderBy('sort_order')->get()->getResultArray(),
            'featured_tournament'=>$db->table('featured_tournament')->where('id',1)->get()->getResultArray(),
            'partner_program'=>$db->table('partner_program')->where('id',1)->get()->getResultArray(),
            'partner_benefits'=>$db->table('partner_benefits')->orderBy('sort_order')->get()->getResultArray(),
            'recommended_features'=>$db->table('recommended_features')->orderBy('sort_order')->get()->getResultArray(),
            'other_platforms_drawbacks'=>$db->table('other_platforms_drawbacks')->orderBy('sort_order')->get()->getResultArray(),
        ]);
    }
    public function updateSettings()
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[]; $allowed=['site_name','hero_headline','hero_subtext','hero_primary_cta_label','hero_primary_cta_url','hero_secondary_cta_label','hero_secondary_cta_url','trust_enabled','games_enabled','tournaments_enabled','featured_enabled','partner_enabled','comparison_enabled','faq_enabled','footer_text','legal_notice'];
        $row=[]; foreach($allowed as $field) if(array_key_exists($field,$d)) $row[$field]=$d[$field];
        foreach(['trust_enabled','games_enabled','tournaments_enabled','featured_enabled','partner_enabled','comparison_enabled','faq_enabled'] as $field) if(isset($row[$field])) $row[$field]=!empty($row[$field])?1:0;
        if(!$row) return $this->failValidationErrors('No site settings supplied.');
        db_connect()->table('site_settings')->where('id',1)->update($row);
        return $this->respond(['success'=>true]);
    }
    public function updateContact()
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[]; $row=[];
        foreach(['support_email','support_phone','address_line'] as $field) if(array_key_exists($field,$d)) $row[$field]=trim((string)$d[$field]);
        if(isset($row['support_email']) && $row['support_email']!=='' && !filter_var($row['support_email'],FILTER_VALIDATE_EMAIL)) return $this->failValidationErrors('Invalid support email.');
        db_connect()->table('contact_info')->where('id',1)->update($row);
        return $this->respond(['success'=>true]);
    }
    public function saveSocialLink($id=null)
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[]; $platform=trim((string)($d['platform']??'')); $url=trim((string)($d['url']??''));
        if($platform==='' || !filter_var($url,FILTER_VALIDATE_URL) || !str_starts_with($url,'https://')) return $this->failValidationErrors('Provide a platform and HTTPS URL.');
        $row=['platform'=>substr($platform,0,60),'url'=>$url,'sort_order'=>(int)($d['sort_order']??0),'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1];
        $db=db_connect(); if($id) $db->table('social_links')->where('id',(int)$id)->update($row); else { $db->table('social_links')->insert($row); $id=(int)$db->insertID(); }
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }
    public function saveSocialAccount($id=null)
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[]; $platform=trim((string)($d['platform']??'')); $url=trim((string)($d['url']??''));
        if($platform==='' || !filter_var($url,FILTER_VALIDATE_URL) || !str_starts_with($url,'https://')) return $this->failValidationErrors('Provide a platform and HTTPS URL.');
        $row=['platform'=>substr($platform,0,60),'account_name'=>substr(trim((string)($d['account_name']??'')),0,120),'url'=>$url,'sort_order'=>(int)($d['sort_order']??0),'is_active'=>empty($d['is_active'])?0:1];
        $db=db_connect(); if($id) $db->table('social_media_accounts')->where('id',(int)$id)->update($row); else { $db->table('social_media_accounts')->insert($row); $id=(int)$db->insertID(); }
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }
    public function deleteSocialAccount($id)
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        db_connect()->table('social_media_accounts')->where('id',(int)$id)->update(['is_active'=>0]);
        return $this->respond(['success'=>true]);
    }

    public function saveFaq($id=null)
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[]; $q=trim((string)($d['question']??'')); $a=trim((string)($d['answer']??''));
        if(strlen($q)<5 || strlen($q)>500 || strlen($a)<5 || strlen($a)>10000) return $this->failValidationErrors('Provide a question and answer.');
        $row=['question'=>$q,'answer'=>$a,'sort_order'=>(int)($d['sort_order']??0),'is_active'=>empty($d['is_active'])?0:1];
        $db=db_connect(); if($id) $db->table('faq_items')->where('id',(int)$id)->update($row); else { $db->table('faq_items')->insert($row); $id=(int)$db->insertID(); }
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }
    public function saveAppVersion()
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[]; $platform=(string)($d['platform']??'android'); $name=trim((string)($d['version_name']??'')); $code=(int)($d['version_code']??0); $url=trim((string)($d['download_url']??''));
        if($platform!=='android' || $name==='' || $code<1 || !filter_var($url,FILTER_VALIDATE_URL) || !str_starts_with($url,'https://') || !preg_match('/\.apk(?:$|\?)/i',(string)parse_url($url,PHP_URL_PATH))) return $this->failValidationErrors('Provide an Android version and a direct HTTPS APK download URL.');
        $db=db_connect();
        $db->query('INSERT INTO app_versions (platform,version_name,version_code,download_url,is_mandatory,release_notes,is_active) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE version_name=VALUES(version_name),download_url=VALUES(download_url),is_mandatory=VALUES(is_mandatory),release_notes=VALUES(release_notes),is_active=VALUES(is_active)', ['android',$name,$code,$url,empty($d['is_mandatory'])?0:1,substr((string)($d['release_notes']??''),0,5000),array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1]);
        $saved=$db->table('app_versions')->where('platform','android')->where('version_code',$code)->get()->getRowArray();
        return $this->respond(['success'=>true,'id'=>(int)$saved['id'],'platform'=>'android']);
    }
    private function listMap(string $type): ?array
    {
        $maps=[
            'trust-badges'=>['table'=>'trust_badges','fields'=>['icon','label','description','sort_order','is_active']],
            'stat-tiles'=>['table'=>'stat_tiles','fields'=>['label','value','sort_order','is_active']],
            'games'=>['table'=>'games','fields'=>['name','slug','icon','image_url','description','sort_order','is_active']],
            'tournament-categories'=>['table'=>'tournament_categories','fields'=>['name','slug','description','schedule_text','prize_pool','entry_fee','fair_play_badge','icon','sort_order','is_active']],
            'faq-items'=>['table'=>'faq_items','fields'=>['question','answer','sort_order','is_active']],
            'social-links'=>['table'=>'social_links','fields'=>['platform','url','sort_order','is_active']],
            'partner-benefits'=>['table'=>'partner_benefits','fields'=>['title','description','icon','sort_order','is_active']],
            'recommended-features'=>['table'=>'recommended_features','fields'=>['title','description','image_url','sort_order','is_active']],
            'other-platforms-drawbacks'=>['table'=>'other_platforms_drawbacks','fields'=>['title','description','sort_order','is_active']],
        ];
        return $maps[$type]??null;
    }
    public function saveListItem($type,$id=null)
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $map=$this->listMap((string)$type); if(!$map) return $this->failNotFound('Unknown website content list.');
        $d=$this->request->getJSON(true)??[]; $row=[];
        foreach($map['fields'] as $field) if(array_key_exists($field,$d)) $row[$field]=$d[$field];
        if(isset($row['is_active'])) $row['is_active']=!empty($row['is_active'])?1:0;
        if(isset($row['sort_order'])) $row['sort_order']=(int)$row['sort_order'];
        if(in_array($type,['games','tournament-categories'],true) && empty($row['slug']) && !empty($row['name'])) $row['slug']=trim(strtolower(preg_replace('/[^a-z0-9]+/i','-',(string)$row['name'])),'-');
        if($type==='games' && isset($row['icon'])) { $row['icon_url']=$row['icon']; unset($row['icon']); }
        if($type==='games' && isset($row['image_url'])) { $row['banner_url']=$row['image_url']; unset($row['image_url']); }
        if(!$row) return $this->failValidationErrors('No content fields supplied.');
        $db=db_connect();
        if($id) $db->table($map['table'])->where('id',(int)$id)->update($row);
        else { $db->table($map['table'])->insert($row); $id=(int)$db->insertID(); }
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }
    public function deleteListItem($type,$id)
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $map=$this->listMap((string)$type); if(!$map) return $this->failNotFound('Unknown website content list.');
        $db=db_connect();
        if($type==='games') $db->table('games')->where('id',(int)$id)->update(['is_active'=>0]);
        else $db->table($map['table'])->where('id',(int)$id)->delete();
        return $this->respond(['success'=>true]);
    }
    public function saveFeaturedTournament()
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[];
        $row=['title'=>substr(trim((string)($d['title']??'')),0,180),'game_name'=>substr(trim((string)($d['game_name']??'')),0,120),'prize_pool'=>substr(trim((string)($d['prize_pool']??'')),0,80),'entry_fee'=>substr(trim((string)($d['entry_fee']??'')),0,80),'players_joined'=>max(0,(int)($d['players_joined']??0)),'players_capacity'=>max(0,(int)($d['players_capacity']??0)),'starts_at'=>substr(trim((string)($d['starts_at']??'')),0,120),'is_live'=>!empty($d['is_live'])?1:0];
        if(!empty($d['tournament_id'])) $row['tournament_id']=(int)$d['tournament_id'];
        db_connect()->table('featured_tournament')->where('id',1)->update($row);
        return $this->respond(['success'=>true]);
    }
    public function savePartnerProgram()
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[]; $headline=trim((string)($d['headline']??''));
        $url=trim((string)($d['cta_url']??''));
        if($headline==='' || ($url!=='' && !str_starts_with($url,'#') && (!filter_var($url,FILTER_VALIDATE_URL) || !str_starts_with($url,'https://')))) return $this->failValidationErrors('Provide a headline and a safe CTA URL.');
        db_connect()->table('partner_program')->where('id',1)->update(['title'=>$headline,'headline'=>$headline,'description'=>substr((string)($d['description']??''),0,5000),'cta_label'=>substr(trim((string)($d['cta_label']??'')),0,80),'cta_url'=>$url]);
        return $this->respond(['success'=>true]);
    }

}

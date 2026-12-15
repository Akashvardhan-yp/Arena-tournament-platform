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
    public function settings()
    {
        if(!$this->actor()) return $this->failForbidden('Website management permission required.');
        $db=db_connect();
        return $this->respond(['site'=>$db->table('site_settings')->where('id',1)->get()->getRowArray(),'contact'=>$db->table('contact_info')->where('id',1)->get()->getRowArray(),'social_links'=>$db->table('social_links')->orderBy('sort_order')->get()->getResultArray(),'social_accounts'=>$db->table('social_media_accounts')->orderBy('sort_order')->get()->getResultArray(),'faqs'=>$db->table('faq_items')->orderBy('sort_order')->get()->getResultArray(),'versions'=>$db->table('app_versions')->orderBy('version_code','DESC')->get()->getResultArray()]);
    }
    public function updateSettings()
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Website management permission required.');
        $d=$this->request->getJSON(true)??[]; $allowed=['site_name','hero_headline','hero_subtext','hero_primary_cta_label','hero_primary_cta_url','hero_secondary_cta_label','hero_secondary_cta_url','trust_enabled','games_enabled','tournaments_enabled','featured_enabled','partner_enabled','faq_enabled','footer_text','legal_notice'];
        $row=[]; foreach($allowed as $field) if(array_key_exists($field,$d)) $row[$field]=$d[$field];
        foreach(['trust_enabled','games_enabled','tournaments_enabled','featured_enabled','partner_enabled','faq_enabled'] as $field) if(isset($row[$field])) $row[$field]=!empty($row[$field])?1:0;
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
        $db=db_connect(); $db->table('app_versions')->insert(['platform'=>'android','version_name'=>$name,'version_code'=>$code,'download_url'=>$url,'is_mandatory'=>empty($d['is_mandatory'])?0:1,'release_notes'=>substr((string)($d['release_notes']??''),0,5000),'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1]);
        return $this->respondCreated(['id'=>(int)$db->insertID(),'platform'=>'android']);
    }
}

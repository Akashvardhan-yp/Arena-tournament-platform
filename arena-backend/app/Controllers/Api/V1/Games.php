<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class Games extends ResourceController
{
    protected $format='json';
    private function actor(): int
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User'); $role=$this->request->getHeaderLine('X-Arena-Authenticated-Role');
        if($role==='admin') return $uid; if($role!=='staff') return 0;
        $db=db_connect(); $active=$db->table('staff_members')->where('user_id',$uid)->where('status','active')->countAllResults()>0;
        $granted=$db->table('staff_permissions')->where('staff_user_id',$uid)->where('permission_key','game')->countAllResults()>0;
        return ($active && $granted)?$uid:0;
    }
    public function index()
    {
        $rows=db_connect()->table('games')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray();
        return $this->respond(['games'=>$rows]);
    }
    public function modes($gameId)
    {
        $rows=db_connect()->table('game_modes')->where('game_id',(int)$gameId)->where('is_active',1)->orderBy('sort_order')->get()->getResultArray();
        return $this->respond(['modes'=>$rows]);
    }
    public function adminIndex()
    {
        if(!$this->actor()) return $this->failForbidden('Game management permission required.');
        $db=db_connect(); $games=$db->table('games')->orderBy('sort_order')->get()->getResultArray();
        foreach($games as &$game) $game['modes']=$db->table('game_modes')->where('game_id',$game['id'])->orderBy('sort_order')->get()->getResultArray();
        return $this->respond(['games'=>$games]);
    }
    public function save($id=null)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Game management permission required.');
        $d=$this->request->getJSON(true)??[]; $name=trim((string)($d['name']??'')); $slug=trim((string)($d['slug']??''));
        if(strlen($name)<2 || strlen($name)>120) return $this->failValidationErrors('Game name is required.');
        if($slug==='') $slug=trim(strtolower(preg_replace('/[^a-z0-9]+/i','-',$name)),'-');
        if(!preg_match('/^[a-z0-9-]{2,140}$/',$slug)) return $this->failValidationErrors('Game slug is invalid.');
        $icon=trim((string)($d['icon_url']??$d['icon']??'')); $banner=trim((string)($d['banner_url']??$d['image_url']??''));
        foreach([$icon,$banner] as $url) if($url!=='' && (!filter_var($url,FILTER_VALIDATE_URL) || !str_starts_with($url,'https://'))) return $this->failValidationErrors('Game media URLs must use HTTPS.');
        $row=['name'=>$name,'slug'=>$slug,'icon_url'=>$icon?:null,'banner_url'=>$banner?:null,'description'=>substr((string)($d['description']??''),0,5000),'sort_order'=>(int)($d['sort_order']??0),'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1];
        $db=db_connect();
        if($id) $db->table('games')->where('id',(int)$id)->update($row);
        else { $db->table('games')->insert($row); $id=(int)$db->insertID(); }
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'game.save','entity_type'=>'game','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }
    public function delete($id = null)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Game management permission required.');
        db_connect()->table('games')->where('id',(int)$id)->update(['is_active'=>0]);
        return $this->respond(['success'=>true]);
    }
    public function saveMode($gameId,$modeId=null)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Game management permission required.');
        $d=$this->request->getJSON(true)??[]; $name=trim((string)($d['name']??'')); $team=(int)($d['team_size']??1);
        if(strlen($name)<2 || strlen($name)>120 || $team<1 || $team>100) return $this->failValidationErrors('Mode name and valid team size are required.');
        $row=['game_id'=>(int)$gameId,'name'=>$name,'team_size'=>$team,'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1,'sort_order'=>(int)($d['sort_order']??0)];
        $db=db_connect();
        if($modeId) $db->table('game_modes')->where('id',(int)$modeId)->where('game_id',(int)$gameId)->update($row);
        else { $db->table('game_modes')->insert($row); $modeId=(int)$db->insertID(); }
        return $this->respond(['success'=>true,'id'=>(int)$modeId]);
    }
    public function deleteMode($gameId,$modeId)
    {
        if(!$this->actor()) return $this->failForbidden('Game management permission required.');
        db_connect()->table('game_modes')->where('id',(int)$modeId)->where('game_id',(int)$gameId)->update(['is_active'=>0]);
        return $this->respond(['success'=>true]);
    }
}

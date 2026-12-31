<?php
namespace App\Controllers\Api\V1;

use CodeIgniter\RESTful\ResourceController;

class AppVersions extends ResourceController
{
    protected $format='json';

    public function latest()
    {
        $platform=strtolower(trim((string)$this->request->getGet('platform')));
        if(!in_array($platform,['android','ios','web'],true)) $platform='android';
        $row=db_connect()->table('app_versions')->where('platform',$platform)->where('is_active',1)
            ->orderBy('version_code','DESC')->get()->getRowArray();
        return $this->respond(['version'=>$row]);
    }

    public function confirmation($versionId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $row=db_connect()->table('app_version_confirmations')->where('user_id',$uid)->where('app_version_id',(int)$versionId)->get()->getRowArray();
        return $this->respond(['confirmation'=>$row]);
    }

    public function confirm($versionId)
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $db=db_connect();
        if(!$db->table('app_versions')->where('id',(int)$versionId)->where('is_active',1)->countAllResults()) return $this->failNotFound('App version is no longer active.');
        $db->query('INSERT IGNORE INTO app_version_confirmations(user_id,app_version_id) VALUES(?,?)',[$uid,(int)$versionId]);
        return $this->respond(['success'=>true,'confirmation'=>$db->table('app_version_confirmations')->where('user_id',$uid)->where('app_version_id',(int)$versionId)->get()->getRowArray()]);
    }
}

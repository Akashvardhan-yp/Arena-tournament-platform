<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;
class Wallet extends ResourceController
{
    protected $format='json';
    public function summary()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $w=db_connect()->table('wallet_accounts')->where('user_id',$uid)->get()->getRowArray();
        if(!$w) return $this->failNotFound('Wallet not found.');
        return $this->respond(['balance_paise'=>(int)$w['balance_paise'],'currency'=>$w['currency'],'status'=>$w['status']]);
    }
    public function transactions()
    {
        $uid=(int)$this->request->getHeaderLine('X-Arena-Authenticated-User');
        $rows=db_connect()->table('wallet_ledger')->where('user_id',$uid)->orderBy('id','DESC')->limit(100)->get()->getResultArray();
        return $this->respond(['transactions'=>$rows]);
    }
}

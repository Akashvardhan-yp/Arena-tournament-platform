<?php
namespace App\Controllers;
use CodeIgniter\Controller;
class Home extends Controller
{
    public function index()
    {
        return $this->response->setJSON(['service'=>'arena-league-api','message'=>'Use the versioned /api/v1 endpoints.']);
    }
}

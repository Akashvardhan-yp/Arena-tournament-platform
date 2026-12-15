<?php
use CodeIgniter\Router\RouteCollection;
/** @var RouteCollection $routes */
$routes->setDefaultNamespace('App\\Controllers');
$routes->setDefaultController('Home');
$routes->setDefaultMethod('index');
$routes->setTranslateURIDashes(false);
$routes->set404Override();
$routes->setAutoRoute(false);
$routes->group('api/v1',['namespace'=>'App\\Controllers\\Api\\V1'],static function(RouteCollection $routes):void{
    $routes->get('health','Health::index');
    $routes->post('auth/register','Auth::register');
    $routes->post('auth/login','Auth::login');
    $routes->post('auth/logout','Auth::logout',['filter'=>'api-auth']);
    $routes->get('auth/me','Auth::me',['filter'=>'api-auth']);
    $routes->get('tournaments','Tournaments::index');
    $routes->post('tournaments/(:num)/book','Tournaments::book/$1',['filter'=>'api-auth']);
    $routes->get('wallet/summary','Wallet::summary',['filter'=>'api-auth']);
    $routes->get('wallet/transactions','Wallet::transactions',['filter'=>'api-auth']);
    $routes->post('admin/tournaments/(:num)/cancel','AdminTournaments::cancel/$1',['filter'=>'api-auth']);
});

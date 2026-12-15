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
    $routes->get('tournaments/(:num)','Tournaments::show/$1',['filter'=>'api-auth']);
    $routes->post('tournaments/(:num)/hold-slots','Tournaments::holdSlots/$1',['filter'=>'api-auth']);
    $routes->delete('tournaments/(:num)/hold-slots','Tournaments::releaseSlots/$1',['filter'=>'api-auth']);
    $routes->post('tournaments/(:num)/check-in','Tournaments::checkIn/$1',['filter'=>'api-auth']);
    $routes->post('tournaments/(:num)/book','Tournaments::book/$1',['filter'=>'api-auth']);
    $routes->get('wallet/summary','Wallet::summary',['filter'=>'api-auth']);
    $routes->get('wallet/transactions','Wallet::transactions',['filter'=>'api-auth']);
    $routes->get('wallet/payment-methods','Wallet::paymentMethods');
    $routes->post('wallet/deposits/zapupi','ZapupiPayments::createOrder',['filter'=>'api-auth']);
    $routes->post('payments/zapupi/webhook','ZapupiPayments::webhook');
    $routes->post('wallet/deposits','Wallet::createDeposit',['filter'=>'api-auth']);
    $routes->get('wallet/deposits','Wallet::deposits',['filter'=>'api-auth']);
    $routes->post('wallet/withdrawals','Wallet::createWithdrawal',['filter'=>'api-auth']);
    $routes->get('wallet/withdrawals','Wallet::withdrawals',['filter'=>'api-auth']);
    $routes->post('admin/tournaments/(:num)/cancel','AdminTournaments::cancel/$1',['filter'=>'api-auth']);
    $routes->get('admin/wallet/payment-settings','AdminWallet::paymentSettings',['filter'=>'api-auth']);
    $routes->post('admin/wallet/payment-settings','AdminWallet::savePaymentSetting',['filter'=>'api-auth']);
    $routes->post('admin/wallet/deposits/(:num)/review','AdminWallet::reviewDeposit/$1',['filter'=>'api-auth']);
    $routes->post('admin/wallet/withdrawals/(:num)/review','AdminWallet::reviewWithdrawal/$1',['filter'=>'api-auth']);
});

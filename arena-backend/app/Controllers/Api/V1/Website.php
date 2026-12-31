<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class Website extends ResourceController
{
    protected $format='json';
    public function platformTerms()
    {
        $row=db_connect()->table('platform_terms')->where('is_active',1)->orderBy('version','DESC')->get()->getRowArray();
        if(!$row) return $this->respond(['terms'=>null]);
        return $this->respond(['terms'=>['id'=>(int)$row['id'],'version'=>(int)$row['version'],'content'=>$row['terms_text'],'is_active'=>(bool)$row['is_active'],'created_at'=>$row['created_at']]]);
    }

    public function index()
    {
        $db=db_connect();
        $settings=$db->table('site_settings')->where('id',1)->get()->getRowArray();
        $games=$db->table('site_games sg')->select('g.id,g.name,g.slug,g.icon_url,g.banner_url,g.description')->join('games g','g.id=sg.game_id')->where('sg.is_active',1)->where('g.is_active',1)->orderBy('sg.sort_order')->get()->getResultArray();
        if(!$games) $games=$db->table('games')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray();
        foreach($games as &$game) { $game['icon']=$game['icon_url']??null; $game['image_url']=$game['banner_url']??null; }
        $tournaments=$db->table('tournaments t')->select('t.id,t.title,t.status,t.entry_fee_paise,t.prize_pool_paise,t.entry_coins,t.per_kill_amount_paise,t.is_sunday_special,t.max_participants,t.registered_count,t.start_time,t.is_featured,t.is_igl,g.name AS game_name')->join('games g','g.id=t.game_id')->whereIn('t.status',['upcoming','registration_open','full'])->orderBy('t.start_time')->limit(20)->get()->getResultArray();
        $featured=$db->table('featured_tournament f')->select('t.id,t.title AS tournament_title,t.status,t.entry_fee_paise,t.prize_pool_paise,t.entry_coins,t.per_kill_amount_paise,t.is_sunday_special,t.start_time,t.registered_count,t.max_participants,g.name AS tournament_game_name,f.title AS cms_title,f.game_name AS cms_game_name,f.prize_pool AS cms_prize_pool,f.entry_fee AS cms_entry_fee,f.players_joined AS cms_players_joined,f.players_capacity AS cms_players_capacity,f.starts_at AS cms_starts_at,f.is_live AS cms_is_live')->join('tournaments t','t.id=f.tournament_id','left')->join('games g','g.id=t.game_id','left')->where('f.id',1)->get()->getRowArray();
        if($featured) { $featured['title']=$featured['cms_title']?:($featured['tournament_title']??''); $featured['game_name']=$featured['cms_game_name']?:($featured['tournament_game_name']??''); $featured['prize_pool']=$featured['cms_prize_pool']?:number_format(((int)($featured['prize_pool_paise']??0))/100,2,'.',''); $featured['entry_fee']=$featured['cms_entry_fee']?:number_format(((int)($featured['entry_fee_paise']??0))/100,2,'.',''); $featured['players_joined']=(int)($featured['cms_players_joined']??$featured['registered_count']??0); $featured['players_capacity']=(int)($featured['cms_players_capacity']??$featured['max_participants']??0); $featured['starts_at']=$featured['cms_starts_at']?:($featured['start_time']??''); $featured['is_live']=isset($featured['cms_is_live'])?(bool)$featured['cms_is_live']:(($featured['status']??'')==='live'); }
        $app=$db->table('app_versions')->where('platform','android')->where('is_active',1)->orderBy('version_code','DESC')->get()->getRowArray();
        $program=$db->table('partner_program')->where('id',1)->get()->getRowArray();
        if($program) { $program['headline']=$program['headline']?:$program['title']; $program['cta_label']=$program['cta_label']?:'Apply Now'; $program['cta_url']=$program['cta_url']?:'#partner'; }
        $recommended=$db->table('recommended_features')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray();
        foreach($recommended as &$item) $item['label']=$item['title'];
        $drawbacks=$db->table('other_platforms_drawbacks')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray();
        foreach($drawbacks as &$item) $item['label']=$item['title'];
        if($app && !empty($app['download_url'])) { $settings['hero_primary_cta_label']='Download APK'; $settings['hero_primary_cta_url']=$app['download_url']; }
        $payload = [
            'site'=>$settings,
            'games'=>$games,
            'tournaments'=>$tournaments,
            'featured_tournament'=>$featured,
            'partner_program'=>$program?[$program]:[],
            'tournament_categories'=>$db->table('tournament_categories')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray(),
            'recommended_features'=>$recommended,
            'other_platforms_drawbacks'=>$drawbacks,
            'trust_badges'=>$db->table('trust_badges')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray(),
            'stat_tiles'=>$db->table('stat_tiles')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray(),
            'faqs'=>$db->table('faq_items')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray(),
            'social_links'=>$db->table('social_links')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray(),
            'social_accounts'=>$db->table('social_media_accounts')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray(),
            'contact'=>$db->table('contact_info')->where('id',1)->get()->getRowArray(),
            'partners'=>$db->table('partners')->where('status','active')->orderBy('name')->get()->getResultArray(),
            'partner_benefits'=>$db->table('partner_benefits')->where('is_active',1)->orderBy('sort_order')->get()->getResultArray(),
            'latest_android'=>$app?['version_name'=>$app['version_name'],'version_label'=>$app['version_name'],'version_code'=>(int)$app['version_code'],'download_url'=>$app['download_url'],'release_notes'=>$app['release_notes'],'mandatory'=>(bool)$app['is_mandatory']]:null,
        ];
        return $this->respond(\App\Libraries\PublicWebsiteContentPolicy::apply($payload));
    }
}

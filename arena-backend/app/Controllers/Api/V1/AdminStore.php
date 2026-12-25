<?php
namespace App\Controllers\Api\V1;
use CodeIgniter\RESTful\ResourceController;

class AdminStore extends ResourceController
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
    public function products()
    {
        if(!$this->actor()) return $this->failForbidden('Store management permission required.');
        return $this->respond(['products'=>db_connect()->table('store_products')->orderBy('id','DESC')->get()->getResultArray(),'categories'=>db_connect()->table('store_categories')->orderBy('sort_order')->get()->getResultArray()]);
    }
    public function saveProduct($id=null)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Store management permission required.');
        $d=$this->request->getJSON(true)??[]; $name=trim((string)($d['name']??'')); $price=(int)($d['price_paise']??0);
        if(strlen($name)<2 || strlen($name)>180 || $price<1) return $this->failValidationErrors('Product name and positive price are required.');
        $image=trim((string)($d['image_url']??''));
        if($image!=='' && (!filter_var($image,FILTER_VALIDATE_URL) || !str_starts_with($image,'https://'))) return $this->failValidationErrors('Product image URL must use HTTPS.');
        $row=['category_id'=>!empty($d['category_id'])?(int)$d['category_id']:null,'name'=>$name,'description'=>substr((string)($d['description']??''),0,10000),'image_url'=>$image?:null,'gallery_urls'=>isset($d['gallery_urls'])?(is_string($d['gallery_urls'])?$d['gallery_urls']:json_encode($d['gallery_urls'])):null,'price_paise'=>$price,'original_price_paise'=>isset($d['original_price_paise'])?max(0,(int)$d['original_price_paise']):null,'discount_percent'=>max(0,min(100,(float)($d['discount_percent']??0))),'stock_quantity'=>max(0,(int)($d['stock_quantity']??0)),'out_of_stock'=>!empty($d['out_of_stock'])?1:0,'is_best_seller'=>!empty($d['is_best_seller'])?1:0,'is_new_arrival'=>!empty($d['is_new_arrival'])?1:0,'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1,'sort_order'=>(int)($d['sort_order']??0)];
        $db=db_connect();
        if($id) $db->table('store_products')->where('id',(int)$id)->update($row);
        else { $db->table('store_products')->insert($row); $id=(int)$db->insertID(); }
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'store.product.save','entity_type'=>'store_product','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }
    public function categories()
    {
        if (!$this->actor()) return $this->failForbidden('Store management permission required.');
        return $this->respond(['categories'=>db_connect()->table('store_categories')->orderBy('sort_order')->get()->getResultArray()]);
    }

    public function saveCategory($id=null)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Store management permission required.');
        $d=$this->request->getJSON(true)??[]; $name=trim((string)($d['name']??''));
        $slug=strtolower(trim((string)($d['slug']??preg_replace('/[^a-z0-9]+/','-',strtolower($name))),'-'));
        $slug=trim($slug,'-');
        if(strlen($name)<2 || strlen($name)>120 || !preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/',$slug)) return $this->failValidationErrors('Enter a category name and valid URL slug.');
        $image=trim((string)($d['image_url']??''));
        if($image!=='' && (!filter_var($image,FILTER_VALIDATE_URL) || !str_starts_with($image,'https://'))) return $this->failValidationErrors('Category image URL must use HTTPS.');
        $row=['name'=>$name,'slug'=>$slug,'image_url'=>$image?:null,'sort_order'=>(int)($d['sort_order']??0),'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1];
        $db=db_connect();
        if($id) $db->table('store_categories')->where('id',(int)$id)->update($row);
        else { $db->table('store_categories')->insert($row); $id=(int)$db->insertID(); }
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'store.category.save','entity_type'=>'store_category','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }

    public function deleteCategory($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Store management permission required.');
        $db=db_connect();
        if(!$db->table('store_categories')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Store category not found.');
        $db->table('store_categories')->where('id',(int)$id)->update(['is_active'=>0]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'store.category.archive','entity_type'=>'store_category','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true]);
    }

    public function deleteProduct($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Store management permission required.');
        $db=db_connect();
        if(!$db->table('store_products')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Store product not found.');
        $db->table('store_products')->where('id',(int)$id)->update(['is_active'=>0,'out_of_stock'=>1,'stock_quantity'=>0]);
        $db->table('store_product_variants')->where('product_id',(int)$id)->update(['is_active'=>0,'stock_quantity'=>0]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'store.product.archive','entity_type'=>'store_product','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true]);
    }

    public function setProductStock($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Store management permission required.');
        $d=$this->request->getJSON(true)??[]; $quantity=(int)($d['stock_quantity']??$d['stockQuantity']??-1);
        if($quantity<0 || $quantity>1000000) return $this->failValidationErrors('Enter a valid non-negative stock quantity.');
        $db=db_connect();
        $variants=$db->table('store_product_variants')->where('product_id',(int)$id)->where('is_active',1)->countAllResults();
        if($variants>0) return $this->fail('This product uses variants. Update stock on each variant instead.',409);
        if(!$db->table('store_products')->where('id',(int)$id)->countAllResults()) return $this->failNotFound('Store product not found.');
        $db->table('store_products')->where('id',(int)$id)->update(['stock_quantity'=>$quantity,'out_of_stock'=>$quantity<=0?1:0]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'store.product.stock','entity_type'=>'store_product','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'stock_quantity'=>$quantity,'out_of_stock'=>$quantity<=0]);
    }

    public function variants($productId)
    {
        if(!$this->actor()) return $this->failForbidden('Store management permission required.');
        if(!db_connect()->table('store_products')->where('id',(int)$productId)->countAllResults()) return $this->failNotFound('Store product not found.');
        return $this->respond(['variants'=>db_connect()->table('store_product_variants')->where('product_id',(int)$productId)->orderBy('sort_order')->orderBy('id')->get()->getResultArray()]);
    }

    public function saveVariant($productId,$id=null)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Store management permission required.');
        $db=db_connect();
        if(!$db->table('store_products')->where('id',(int)$productId)->countAllResults()) return $this->failNotFound('Store product not found.');
        $d=$this->request->getJSON(true)??[]; $name=trim((string)($d['name']??'')); $price=(int)($d['price_paise']??0);
        if(strlen($name)<1 || strlen($name)>120 || $price<1) return $this->failValidationErrors('Variant name and positive price are required.');
        $options=$d['options']??null;
        if(is_array($options)) $options=json_encode($options);
        if(is_string($options) && strlen($options)>4000) return $this->failValidationErrors('Variant options are too long.');
        $row=['product_id'=>(int)$productId,'name'=>$name,'options'=>$options,'price_paise'=>$price,'stock_quantity'=>max(0,(int)($d['stock_quantity']??0)),'is_active'=>array_key_exists('is_active',$d)?(!empty($d['is_active'])?1:0):1,'sort_order'=>(int)($d['sort_order']??0)];
        if($id) {
            if(!$db->table('store_product_variants')->where('id',(int)$id)->where('product_id',(int)$productId)->countAllResults()) return $this->failNotFound('Product variant not found.');
            $db->table('store_product_variants')->where('id',(int)$id)->update($row);
        } else { $db->table('store_product_variants')->insert($row); $id=(int)$db->insertID(); }
        $db->query('UPDATE store_products SET out_of_stock = NOT EXISTS (SELECT 1 FROM store_product_variants WHERE product_id=? AND is_active=1 AND stock_quantity>0) WHERE id=?',[(int)$productId,(int)$productId]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'store.variant.save','entity_type'=>'store_product_variant','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true,'id'=>(int)$id]);
    }

    public function deleteVariant($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Store management permission required.');
        $db=db_connect(); $variant=$db->table('store_product_variants')->where('id',(int)$id)->get()->getRowArray();
        if(!$variant) return $this->failNotFound('Product variant not found.');
        $db->table('store_product_variants')->where('id',(int)$id)->update(['is_active'=>0,'stock_quantity'=>0]);
        $db->query('UPDATE store_products SET out_of_stock = NOT EXISTS (SELECT 1 FROM store_product_variants WHERE product_id=? AND is_active=1 AND stock_quantity>0) WHERE id=?',[(int)$variant['product_id'],(int)$variant['product_id']]);
        $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'store.variant.archive','entity_type'=>'store_product_variant','entity_id'=>(int)$id]);
        return $this->respond(['success'=>true]);
    }

    public function orders()
    {
        if(!$this->actor()) return $this->failForbidden('Store management permission required.');
        $rows=db_connect()->table('store_orders o')->select('o.*,p.username,u.email')->join('player_profiles p','p.id=o.player_id')->join('users u','u.id=p.user_id')->orderBy('o.id','DESC')->limit(200)->get()->getResultArray();
        foreach($rows as &$row) $row['items']=db_connect()->table('store_order_items')->where('order_id',$row['id'])->get()->getResultArray();
        return $this->respond(['orders'=>$rows]);
    }
    public function updateOrder($id)
    {
        $actor=$this->actor(); if(!$actor) return $this->failForbidden('Store management permission required.');
        $d=$this->request->getJSON(true)??[]; $status=(string)($d['status']??'');
        if(!in_array($status,['processing','shipped','delivered','cancelled','refunded'],true)) return $this->failValidationErrors('Invalid order status.');
        $db=db_connect(); $db->transBegin();
        try {
            $order=$db->query('SELECT * FROM store_orders WHERE id=? FOR UPDATE',[(int)$id])->getRowArray();
            if(!$order) { $db->transRollback(); return $this->failNotFound('Store order not found.'); }
            if(in_array($status,['cancelled','refunded'],true)) {
                if(in_array($order['status'],['shipped','delivered'],true)) { $db->transRollback(); return $this->fail('Shipped or delivered orders cannot be refunded through this endpoint.',409); }
                if(!$order['refunded_at']) {
                    $profile=$db->table('player_profiles')->where('id',$order['player_id'])->get()->getRowArray();
                    $wallet=$db->query('SELECT * FROM wallet_accounts WHERE user_id=? FOR UPDATE',[(int)$profile['user_id']])->getRowArray();
                    if(!$wallet) throw new \RuntimeException('Wallet missing for store refund');
                    $deposit=(int)$order['wallet_deposit_paise']; $winnings=(int)$order['wallet_winnings_paise'];
                    $newDeposit=(int)$wallet['deposit_paise']+$deposit; $newWinnings=(int)$wallet['winnings_paise']+$winnings;
                    $total=$newDeposit+$newWinnings+(int)$wallet['bonus_paise'];
                    $db->table('wallet_accounts')->where('id',$wallet['id'])->update(['deposit_paise'=>$newDeposit,'winnings_paise'=>$newWinnings]);
                    $db->table('wallet_ledger')->insert(['wallet_account_id'=>$wallet['id'],'user_id'=>$profile['user_id'],'entry_type'=>'admin_adjustment','amount_paise'=>$deposit+$winnings,'balance_after_paise'=>$total,'deposit_delta_paise'=>$deposit,'winnings_delta_paise'=>$winnings,'bonus_delta_paise'=>0,'reference_type'=>'store_order','reference_id'=>(int)$id,'idempotency_key'=>'store-refund:'.(int)$id,'description'=>'Store order refund']);
                    $items=$db->table('store_order_items')->where('order_id',(int)$id)->get()->getResultArray();
                    foreach($items as $item) {
                        if(!empty($item['variant_id'])) {
                            $db->table('store_product_variants')->where('id',(int)$item['variant_id'])
                                ->set('stock_quantity','stock_quantity+'.(int)$item['quantity'],false)->update();
                            if(!empty($item['product_id'])) {
                                $db->query('UPDATE store_products SET out_of_stock = NOT EXISTS (SELECT 1 FROM store_product_variants WHERE product_id=? AND is_active=1 AND stock_quantity>0) WHERE id=?',[(int)$item['product_id'],(int)$item['product_id']]);
                            }
                        } elseif(!empty($item['product_id'])) {
                            $db->table('store_products')->where('id',(int)$item['product_id'])
                                ->set('stock_quantity','stock_quantity+'.(int)$item['quantity'],false)
                                ->set('out_of_stock',0)->update();
                        }
                    }
                }
                $db->table('store_orders')->where('id',(int)$id)->update(['status'=>'refunded','refunded_at'=>date('Y-m-d H:i:s')]);
            } else {
                $update=['status'=>$status];
                if(isset($d['tracking_number'])) $update['tracking_number']=substr(trim((string)$d['tracking_number']),0,120);
                $db->table('store_orders')->where('id',(int)$id)->update($update);
            }
            $db->table('audit_logs')->insert(['actor_user_id'=>$actor,'action'=>'store.order.'.$status,'entity_type'=>'store_order','entity_id'=>(int)$id]);
            if($db->transStatus()===false) throw new \RuntimeException('Store order update failed');
            $db->transCommit();
            return $this->respond(['success'=>true,'status'=>$status]);
        } catch(\Throwable $e) {
            $db->transRollback(); log_message('error','Store order update failed: '.$e->getMessage());
            return $this->failServerError('Could not update store order.');
        }
    }
}
